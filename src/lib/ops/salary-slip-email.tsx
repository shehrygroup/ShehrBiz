import "server-only";

import { buffer as readStreamToBuffer } from "node:stream/consumers";
import { pdf } from "@react-pdf/renderer";
import {
  SalarySlipDocument,
  type SalarySlipInput,
} from "@/features/payroll/slip-document";
import { money, previousPeriod, riyadhToday } from "@/features/payroll/calc";
import { createViewUrl } from "@/lib/r2/presign";
import { createAdminClient } from "@/lib/supabase/admin";
import { insertSalaryNotificationLog } from "./salary-notification-log";
import { isSmtpConfigured, sendMail } from "./smtp";

const ENGLISH_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SEND_CONCURRENCY = 3;

export type SalarySlipEmailResult = {
  status: "skipped" | "ok" | "partial" | "failed";
  detail: string;
  period: { year: number; month: number };
};

type PayrollRow = {
  id: string;
  base_salary: number;
  bonus: number;
  advances: number;
  deductions: number;
  net_salary: number;
  employee: {
    id: string;
    employee_code: string | null;
    name_en: string;
    iqama_number: string | null;
    email: string | null;
    phone: string | null;
  } | null;
};

type InstitutionRow = {
  company_name_en: string | null;
  company_name_ar: string | null;
  logo_key: string | null;
  tax_id: string | null;
  cr_number: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  letterhead_top_mm: number | null;
  letterhead_bottom_mm: number | null;
  watermark_opacity: number | null;
};

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function logoDataUrl(objectKey: string | null): Promise<string | null> {
  if (!objectKey) return null;
  try {
    const { viewUrl } = await createViewUrl(objectKey);
    const response = await fetch(viewUrl);
    if (!response.ok) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get("content-type") || "image/webp";
    return `data:${contentType};base64,${buffer.toString("base64")}`;
  } catch {
    return null;
  }
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function run(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]!);
    }
  }
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => run());
  await Promise.all(runners);
  return results;
}

async function renderSlipPdf(
  slip: SalarySlipInput,
  institution: {
    company: string;
    companyAr?: string | null;
    logoSrc: string | null;
    taxId?: string | null;
    crNumber?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    letterheadTopMm?: number;
    letterheadBottomMm?: number;
    watermarkOpacity?: number;
  },
): Promise<Buffer> {
  const instance = pdf(
    <SalarySlipDocument slip={slip} institution={institution} />,
  );
  const stream = await instance.toBuffer();
  const bytes = await readStreamToBuffer(stream as NodeJS.ReadableStream);
  return Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
}

async function safeLog(input: {
  payrollId: string;
  employeeId: string;
  status: "ok" | "failed";
  detail: string;
}): Promise<void> {
  try {
    await insertSalaryNotificationLog({
      payrollId: input.payrollId,
      employeeId: input.employeeId,
      channel: "email",
      status: input.status,
      detail: input.detail,
    });
  } catch {
    /* do not fail the whole job if logging fails */
  }
}

export async function runSalarySlipEmailJob(): Promise<SalarySlipEmailResult> {
  const { year, month } = previousPeriod(riyadhToday());
  const periodLabel = `${ENGLISH_MONTHS[month - 1]} ${year}`;
  const periodKey = `${year}-${String(month).padStart(2, "0")}`;

  if (!isSmtpConfigured()) {
    return {
      status: "skipped",
      period: { year, month },
      detail: `SMTP not configured (set GMAIL_SMTP_USER + GMAIL_SMTP_APP_PASSWORD). Period ${periodKey} not emailed.`,
    };
  }

  const admin = createAdminClient();
  const [{ data: payrollRows, error: payrollError }, { data: institutionRows, error: institutionError }] =
    await Promise.all([
      admin
        .from("monthly_payrolls")
        .select(
          `
          id, base_salary, bonus, advances, deductions, net_salary,
          employee:employees!monthly_payrolls_employee_id_fkey(
            id, employee_code, name_en, iqama_number, email, phone
          )
        `,
        )
        .eq("period_year", year)
        .eq("period_month", month),
      admin
        .from("institution_settings")
        .select(
          "company_name_en, company_name_ar, logo_key, tax_id, cr_number, address, phone, email, letterhead_top_mm, letterhead_bottom_mm, watermark_opacity",
        )
        .limit(1),
    ]);

  if (payrollError) {
    return {
      status: "failed",
      period: { year, month },
      detail: `Could not load payroll for ${periodKey}: ${payrollError.message}`,
    };
  }
  if (institutionError) {
    return {
      status: "failed",
      period: { year, month },
      detail: `Could not load institution settings: ${institutionError.message}`,
    };
  }

  const rows = (payrollRows ?? []) as unknown as PayrollRow[];
  if (rows.length === 0) {
    return {
      status: "skipped",
      period: { year, month },
      detail: `No monthly_payrolls rows for ${periodKey}. Save payroll first.`,
    };
  }

  const institution = (institutionRows?.[0] ?? null) as InstitutionRow | null;
  const company =
    institution?.company_name_en || institution?.company_name_ar || "ShehryBiz";
  const logoSrc = await logoDataUrl(institution?.logo_key ?? null);

  const withEmail: Array<{
    email: string;
    payrollId: string;
    employeeId: string;
    slip: SalarySlipInput;
  }> = [];
  let missingEmail = 0;
  let needWhatsapp = 0;

  for (const row of rows) {
    const employee = Array.isArray(row.employee) ? row.employee[0] : row.employee;
    if (!employee) {
      missingEmail += 1;
      continue;
    }
    const email = employee.email?.trim() ?? "";
    const phone = employee.phone?.trim() ?? "";
    if (!email) {
      missingEmail += 1;
      if (phone) needWhatsapp += 1;
      continue;
    }
    const code = employee.employee_code ?? employee.id;
    withEmail.push({
      email,
      payrollId: String(row.id),
      employeeId: employee.id,
      slip: {
        employeeCode: employee.employee_code ?? "—",
        name: employee.name_en || "—",
        iqama: employee.iqama_number ?? "—",
        period: periodLabel,
        base: money(num(row.base_salary)),
        bonus: money(num(row.bonus)),
        advances: money(num(row.advances)),
        deductions: money(num(row.deductions)),
        net: money(num(row.net_salary)),
        filename: `salary-slip-${code}-${periodKey}.pdf`,
      },
    });
  }

  if (withEmail.length === 0) {
    return {
      status: "skipped",
      period: { year, month },
      detail: [
        `Period ${periodKey}: ${rows.length} payroll row(s), none with employee email`,
        needWhatsapp > 0 ? `need_whatsapp ${needWhatsapp}` : null,
      ]
        .filter(Boolean)
        .join(". ") + ".",
    };
  }

  const outcomes = await mapPool(withEmail, SEND_CONCURRENCY, async (item) => {
    try {
      const buffer = await renderSlipPdf(item.slip, {
        company,
        companyAr: institution?.company_name_ar,
        logoSrc,
        taxId: institution?.tax_id,
        crNumber: institution?.cr_number,
        address: institution?.address,
        phone: institution?.phone,
        email: institution?.email,
        letterheadTopMm: Number(institution?.letterhead_top_mm ?? 0),
        letterheadBottomMm: Number(institution?.letterhead_bottom_mm ?? 0),
        watermarkOpacity: Number(institution?.watermark_opacity ?? 0.08),
      });

      await sendMail({
        to: item.email,
        subject: `Salary slip — ${periodLabel}`,
        text: [
          `Dear ${item.slip.name},`,
          "",
          `Please find attached your salary slip for ${periodLabel}.`,
          "",
          `Net: SAR ${item.slip.net}`,
          "",
          company,
        ].join("\n"),
        attachments: [
          {
            filename: item.slip.filename,
            content: buffer,
            contentType: "application/pdf",
          },
        ],
      });
      await safeLog({
        payrollId: item.payrollId,
        employeeId: item.employeeId,
        status: "ok",
        detail: `Emailed ${item.email} for ${periodKey}`,
      });
      return { ok: true as const, email: item.email };
    } catch (error) {
      const message = error instanceof Error ? error.message : "send failed";
      await safeLog({
        payrollId: item.payrollId,
        employeeId: item.employeeId,
        status: "failed",
        detail: message,
      });
      return { ok: false as const, email: item.email, message };
    }
  });

  const sent = outcomes.filter((row) => row.ok).length;
  const failed = outcomes.filter((row) => !row.ok);
  const failSample = failed
    .slice(0, 3)
    .map((row) => `${row.email}: ${"message" in row ? row.message : "error"}`)
    .join("; ");

  const detailParts = [
    `Period ${periodKey}: sent ${sent}/${withEmail.length}`,
    missingEmail > 0 ? `skipped no-email ${missingEmail}` : null,
    needWhatsapp > 0 ? `need_whatsapp ${needWhatsapp}` : null,
    failed.length > 0 ? `failed ${failed.length}${failSample ? ` (${failSample})` : ""}` : null,
  ].filter(Boolean);

  let status: SalarySlipEmailResult["status"] = "ok";
  if (sent === 0) status = "failed";
  else if (failed.length > 0) status = "partial";

  return {
    status,
    period: { year, month },
    detail: detailParts.join(". ") + ".",
  };
}
