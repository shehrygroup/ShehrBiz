"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/contexts/language-context";
import { useRegisterPageExport } from "@/features/printing/export-context";
import { downloadXlsx } from "@/features/printing/xlsx";
import { getInstitutionSettings } from "@/features/settings-system/api";
import type { InstitutionSettings } from "@/features/settings-system/types";
import { whatsAppUrl } from "@/features/dashboard/calc";
import { buildDrafts, listPayrollShops, listSavedPayroll, savePayroll } from "./api";
import {
  excelText,
  money,
  netPay,
  parseMoney,
} from "./calc";
import {
  buildSalarySlipWhatsAppText,
  logSalaryNotification,
} from "./notification-logs";
import {
  buildMudadCsv,
  buildSalaryReport,
  filterPayrollDrafts,
  salaryExcelRows,
  salaryReportExportColumns,
  salaryReportExportRows,
} from "./salary-report";
import { downloadSalaryReportPdf } from "./salary-report-pdf";
import { downloadSalarySlipPdf } from "./slip-pdf";
import type { PayrollDraft, PayrollShop } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

type EditorRow = {
  employeeId: string;
  employeeCode: string | null;
  nameEn: string;
  nameAr: string | null;
  iqama: string | null;
  bank: string | null;
  bankCode: string | null;
  iban: string | null;
  phone: string | null;
  email: string | null;
  storeId: string | null;
  storeCode: string | null;
  storeNameEn: string | null;
  storeNameAr: string | null;
  payrollId: string | null;
  base: string;
  bonus: string;
  advances: string;
  deductions: string;
  saved: boolean;
};

const MONTH_KEYS = [
  "month1",
  "month2",
  "month3",
  "month4",
  "month5",
  "month6",
  "month7",
  "month8",
  "month9",
  "month10",
  "month11",
  "month12",
] as const;

function toEditor(row: PayrollDraft): EditorRow {
  return {
    employeeId: row.employeeId,
    employeeCode: row.employeeCode,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    iqama: row.iqama,
    bank: row.bank,
    bankCode: row.bankCode,
    iban: row.iban,
    phone: row.phone,
    email: row.email,
    storeId: row.storeId,
    storeCode: row.storeCode,
    storeNameEn: row.storeNameEn,
    storeNameAr: row.storeNameAr,
    payrollId: row.payrollId,
    base: money(row.base),
    bonus: money(row.bonus),
    advances: money(row.advances),
    deductions: money(row.deductions),
    saved: row.saved,
  };
}

function mudadIncomplete(rows: EditorRow[]): number {
  return rows.filter((row) => !row.bankCode?.trim() || !row.iban?.trim()).length;
}

type PayrollScreenProps = {
  initialYear: string;
  initialMonth: string;
};

export function PayrollScreen({ initialYear, initialMonth }: PayrollScreenProps) {
  const { t, dir } = useLanguage();
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [rows, setRows] = useState<EditorRow[]>([]);
  const [shops, setShops] = useState<PayrollShop[]>([]);
  const [storeFilter, setStoreFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [warning, setWarning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [slippingId, setSlippingId] = useState<string | null>(null);
  const [whatsappId, setWhatsappId] = useState<string | null>(null);
  const [whatsappNote, setWhatsappNote] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const institutionRef = useRef<InstitutionSettings | null | undefined>(undefined);

  const periodYear = Number(year);
  const periodMonth = Number(month);
  const periodReady = Number.isInteger(periodYear) && periodYear >= 2000 && periodMonth >= 1 && periodMonth <= 12;

  async function loadInstitution(): Promise<InstitutionSettings | null> {
    if (institutionRef.current !== undefined) return institutionRef.current;
    try {
      institutionRef.current = await getInstitutionSettings();
    } catch {
      institutionRef.current = null;
    }
    return institutionRef.current;
  }

  useEffect(() => {
    let active = true;
    listPayrollShops()
      .then((shopRows) => {
        if (active) setShops(shopRows);
      })
      .catch(() => {
        /* shop filter stays empty */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!periodReady) return;
    let active = true;
    listSavedPayroll(periodYear, periodMonth)
      .then((list) => {
        if (active) setRows(list.map(toEditor));
      })
      .catch(() => {
        if (active) setError(t.payroll.loadError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [periodMonth, periodReady, periodYear, t.payroll.loadError]);

  function beginPeriodChange(nextYear: string, nextMonth: string) {
    setLoading(true);
    setError(null);
    setSaved(false);
    setYear(nextYear);
    setMonth(nextMonth);
  }

  function patch(employeeId: string, field: "base" | "bonus" | "advances" | "deductions", value: string) {
    setSaved(false);
    setRows((current) =>
      current.map((row) =>
        row.employeeId === employeeId ? { ...row, [field]: value, saved: false } : row,
      ),
    );
  }

  async function generate() {
    if (!periodReady) return;
    setWarning(false);
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const drafts = await buildDrafts(periodYear, periodMonth);
      setRows((current) => {
        const kept = new Map(current.map((row) => [row.employeeId, row]));
        const draftIds = new Set(drafts.map((draft) => draft.employeeId));
        const merged = drafts.map((draft) => {
          const editor = toEditor(draft);
          const previous = kept.get(draft.employeeId);
          if (!previous) return editor;
          return {
            ...editor,
            base: previous.base,
            bonus: previous.bonus,
            advances: previous.advances,
            deductions: previous.deductions,
            saved: previous.saved,
            payrollId: previous.payrollId,
          };
        });
        const extras = current.filter((row) => !draftIds.has(row.employeeId));
        return [...merged, ...extras];
      });
      setSaving(false);
    } catch {
      setError(t.payroll.loadError);
      setSaving(false);
    }
  }

  const parsedRows = useMemo((): PayrollDraft[] | null => {
    const next: PayrollDraft[] = [];
    for (const row of rows) {
      const base = parseMoney(row.base);
      const bonus = parseMoney(row.bonus);
      const advances = parseMoney(row.advances);
      const deductions = parseMoney(row.deductions);
      if (base === null || bonus === null || advances === null || deductions === null) {
        return null;
      }
      next.push({
        employeeId: row.employeeId,
        employeeCode: row.employeeCode,
        nameEn: row.nameEn,
        nameAr: row.nameAr,
        iqama: row.iqama,
        bank: row.bank,
        bankCode: row.bankCode,
        iban: row.iban,
        phone: row.phone,
        email: row.email,
        storeId: row.storeId,
        storeCode: row.storeCode,
        storeNameEn: row.storeNameEn,
        storeNameAr: row.storeNameAr,
        payrollId: row.payrollId,
        base,
        bonus,
        advances,
        deductions,
        saved: true,
      });
    }
    return next;
  }, [rows]);

  const monthLabel = (value: string) => {
    const index = Number(value) - 1;
    const key = MONTH_KEYS[index];
    return key ? t.payroll[key] : value;
  };

  const periodLabel = `${monthLabel(month)} ${year}`;
  const selectedShop = shops.find((shop) => shop.id === storeFilter) ?? null;
  const storeLabel = !storeFilter
    ? t.payroll.allStores
    : dir === "rtl" && selectedShop?.name_ar
      ? selectedShop.name_ar
      : selectedShop?.name_en || selectedShop?.store_code || t.payroll.allStores;
  const visibleRows = useMemo(
    () => (storeFilter ? rows.filter((row) => row.storeId === storeFilter) : rows),
    [rows, storeFilter],
  );

  const salaryReport = useMemo(() => {
    if (!parsedRows || !periodReady) return null;
    return buildSalaryReport(
      filterPayrollDrafts(parsedRows, storeFilter),
      {
        year: periodYear,
        month: periodMonth,
        label: periodLabel,
      },
      {
        allStores: !storeFilter,
        storeCode: storeFilter ? selectedShop?.store_code ?? null : null,
        storeLabel,
      },
    );
  }, [
    parsedRows,
    periodLabel,
    periodMonth,
    periodReady,
    periodYear,
    selectedShop?.store_code,
    storeFilter,
    storeLabel,
  ]);

  async function onSave() {
    if (!periodReady) return;
    if (!parsedRows) {
      setError(t.payroll.amountInvalid);
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await savePayroll(periodYear, periodMonth, parsedRows);
      const refreshed = await listSavedPayroll(periodYear, periodMonth);
      setRows(refreshed.map(toEditor));
      setSaved(true);
      setSaving(false);
    } catch {
      setError(t.payroll.saveError);
      setSaving(false);
    }
  }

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
  ];

  async function downloadSlip(row: EditorRow) {
    if (!row.saved || !periodReady) return;
    const base = parseMoney(row.base);
    const bonus = parseMoney(row.bonus);
    const advances = parseMoney(row.advances);
    const deductions = parseMoney(row.deductions);
    if (base === null || bonus === null || advances === null || deductions === null) {
      setError(t.payroll.amountInvalid);
      return;
    }
    setSlippingId(row.employeeId);
    setError(null);
    try {
      const institution = await loadInstitution();
      const code = row.employeeCode ?? row.employeeId;
      await downloadSalarySlipPdf(
        {
          employeeCode: row.employeeCode ?? "—",
          name: row.nameEn || "—",
          iqama: row.iqama ?? "—",
          period: `${ENGLISH_MONTHS[periodMonth - 1]} ${periodYear}`,
          base: money(base),
          bonus: money(bonus),
          advances: money(advances),
          deductions: money(deductions),
          net: money(netPay(base, bonus, advances, deductions)),
          filename: `salary-slip-${code}-${periodYear}-${String(periodMonth).padStart(2, "0")}.pdf`,
        },
        institution,
      );
    } catch {
      setError(t.payroll.slipError);
    } finally {
      setSlippingId(null);
    }
  }

  async function downloadReportPdf() {
    if (!salaryReport || salaryReport.rows.length === 0) {
      setError(t.payroll.reportEmpty);
      return;
    }
    setReporting(true);
    setError(null);
    try {
      const institution = await loadInstitution();
      await downloadSalaryReportPdf(salaryReport, institution, {
        title: t.payroll.reportTitle,
        store: t.payroll.shop,
        headcount: t.payroll.reportHeadcount,
        base: t.payroll.base,
        bonus: t.payroll.bonus,
        advances: t.payroll.advances,
        deductions: t.payroll.deductions,
        net: t.payroll.net,
        code: "Employee ID",
        name: t.payroll.employee,
        iqama: "Iqama/ID",
        bankCode: "Bank Code",
        iban: "IBAN",
        totals: t.payroll.reportTotals,
        generated: t.payroll.reportGenerated,
        formula: t.payroll.reportFormula,
      });
    } catch {
      setError(t.payroll.reportError);
    } finally {
      setReporting(false);
    }
  }

  async function openWhatsAppSlip(row: EditorRow) {
    if (!row.saved || !periodReady) return;
    const phone = row.phone?.trim() ?? "";
    if (!phone) {
      setError(t.payroll.whatsappNoPhone);
      return;
    }
    const base = parseMoney(row.base);
    const bonus = parseMoney(row.bonus);
    const advances = parseMoney(row.advances);
    const deductions = parseMoney(row.deductions);
    if (base === null || bonus === null || advances === null || deductions === null) {
      setError(t.payroll.amountInvalid);
      return;
    }
    setWhatsappId(row.employeeId);
    setError(null);
    setWhatsappNote(null);
    try {
      const institution = await loadInstitution();
      const company =
        institution?.company_name_en || institution?.company_name_ar || "ShehryBiz";
      const period = `${ENGLISH_MONTHS[periodMonth - 1]} ${periodYear}`;
      const text = buildSalarySlipWhatsAppText({
        company,
        period,
        name: row.nameEn || "—",
        employeeCode: row.employeeCode ?? "—",
        base: money(base),
        bonus: money(bonus),
        advances: money(advances),
        deductions: money(deductions),
        net: money(netPay(base, bonus, advances, deductions)),
      });
      const href = whatsAppUrl(text, phone);
      window.open(href, "_blank", "noopener,noreferrer");
      await logSalaryNotification({
        payrollId: row.payrollId,
        employeeId: row.employeeId,
        channel: "whatsapp",
        status: "opened",
        detail: `Opened wa.me for ${period}`,
      });
      setWhatsappNote(t.payroll.whatsappLogged);
    } catch {
      setError(t.payroll.whatsappError);
    } finally {
      setWhatsappId(null);
    }
  }

  function warnMudadGaps() {
    const incomplete = mudadIncomplete(visibleRows);
    if (incomplete > 0) {
      setError(t.payroll.mudadWarning.replace("{n}", String(incomplete)));
    } else {
      setError(null);
    }
  }

  function downloadCsv() {
    if (!salaryReport || salaryReport.rows.length === 0) {
      setError(t.payroll.reportEmpty);
      return;
    }
    warnMudadGaps();
    const csv = buildMudadCsv(salaryReport);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${salaryReport.mudadFilename}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadExcel() {
    if (!salaryReport || salaryReport.rows.length === 0) {
      setError(t.payroll.reportEmpty);
      return;
    }
    warnMudadGaps();
    downloadXlsx({
      title: `${t.payroll.reportTitle} · ${periodLabel} · ${salaryReport.storeLabel}`,
      filename: salaryReport.mudadFilename,
      columns: [
        { key: "code", header: "Employee ID" },
        { key: "iqama", header: "Iqama/ID" },
        { key: "bankCode", header: "Bank Code" },
        { key: "iban", header: "IBAN" },
        { key: "name", header: t.payroll.employee },
        { key: "base", header: "Basic Salary" },
        { key: "bonus", header: "Bonus/Allowances" },
        { key: "advances", header: "Advances" },
        { key: "deductions", header: "Deductions" },
        { key: "net", header: "Net Salary" },
      ],
      rows: salaryExcelRows(salaryReport).map((row) => ({
        ...row,
        iqama: excelText(row.iqama),
        iban: excelText(row.iban),
      })),
    });
  }

  useRegisterPageExport(() => {
    if (!salaryReport || salaryReport.rows.length === 0) return null;
    return {
      title: t.payroll.reportTitle,
      filename: salaryReport.filename,
      subtitle: `${periodLabel} · ${salaryReport.storeLabel} · ${t.payroll.reportFormula}`,
      orientation: "landscape",
      summary: [
        { label: t.payroll.shop, value: salaryReport.storeLabel },
        { label: t.payroll.reportHeadcount, value: String(salaryReport.totals.headcount) },
        { label: t.payroll.base, value: money(salaryReport.totals.base) },
        { label: t.payroll.bonus, value: money(salaryReport.totals.bonus) },
        { label: t.payroll.advances, value: money(salaryReport.totals.advances) },
        { label: t.payroll.deductions, value: money(salaryReport.totals.deductions) },
        { label: t.payroll.net, value: money(salaryReport.totals.net) },
      ],
      columns: [
        ...salaryReportExportColumns({
          code: "Employee ID",
          name: t.payroll.employee,
          iqama: "Iqama/ID",
          bankCode: "Bank Code",
          iban: "IBAN",
          base: t.payroll.base,
          bonus: t.payroll.bonus,
          advances: t.payroll.advances,
          deductions: t.payroll.deductions,
          net: t.payroll.net,
        }),
      ].map((column) =>
        ["base", "bonus", "advances", "deductions", "net"].includes(column.key)
          ? { ...column, align: "right" as const }
          : column,
      ),
      rows: salaryReportExportRows(salaryReport).map((row) => ({
        ...row,
        iqama: excelText(String(row.iqama ?? "")),
        iban: excelText(String(row.iban ?? "")),
      })),
      totals: {
        code: t.payroll.reportTotals,
        name: String(salaryReport.totals.headcount),
        base: money(salaryReport.totals.base),
        bonus: money(salaryReport.totals.bonus),
        advances: money(salaryReport.totals.advances),
        deductions: money(salaryReport.totals.deductions),
        net: money(salaryReport.totals.net),
      },
      notes: [t.payroll.reportFormula],
    };
  });

  const mudadGaps = mudadIncomplete(visibleRows);
  const totals = salaryReport?.totals;

  return (
    <div className="space-y-4">
      <Link
        href="/employees"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--erp-border)] bg-white px-3 text-sm font-medium text-slate-700"
      >
        <ArrowLeft className={`size-4 ${dir === "rtl" ? "rotate-180" : ""}`} />
        {t.common.back}
      </Link>

      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-slate-900">{t.payroll.title}</h1>
        <p className="text-sm text-slate-500">{t.payroll.subtitle}</p>
        <p className="text-sm text-slate-500">{t.payroll.whatsappHint}</p>
      </div>

      {visibleRows.length > 0 && mudadGaps > 0 ? (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
        >
          {t.payroll.mudadWarning.replace("{n}", String(mudadGaps))}
        </p>
      ) : null}

      <div className="grid gap-3 rounded-xl border border-[var(--erp-border)] bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-slate-900">{t.payroll.shop}</span>
          <select
            value={storeFilter}
            onChange={(event) => setStoreFilter(event.target.value)}
            className={fieldClass}
          >
            <option value="">{t.payroll.allStores}</option>
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.payroll.year}</span>
          <input
            inputMode="numeric"
            value={year}
            onChange={(event) => {
              const next = event.target.value.replace(/\D/g, "").slice(0, 4);
              beginPeriodChange(next, month);
            }}
            className={`${fieldClass} tabular-nums`}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.payroll.month}</span>
          <select
            value={month}
            onChange={(event) => beginPeriodChange(year, event.target.value)}
            className={fieldClass}
          >
            {MONTH_KEYS.map((key, index) => (
              <option key={key} value={String(index + 1)}>
                {t.payroll[key]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="button"
            onClick={() => setWarning(true)}
            disabled={!periodReady || saving}
            className="min-h-11 w-full rounded-xl border border-[var(--erp-primary)] px-4 text-sm font-semibold text-[var(--erp-primary)] disabled:opacity-60"
          >
            {t.payroll.generate}
          </button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <button
            type="button"
            onClick={() => void downloadReportPdf()}
            disabled={!totals || totals.headcount === 0 || reporting}
            className="min-h-11 flex-1 rounded-xl bg-[var(--erp-primary)] px-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {reporting ? t.common.loading : t.payroll.reportPdf}
          </button>
          <button
            type="button"
            onClick={downloadExcel}
            disabled={!totals || totals.headcount === 0}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-semibold text-slate-700 disabled:opacity-60"
          >
            {t.payroll.exportExcel}
          </button>
          <button
            type="button"
            onClick={downloadCsv}
            disabled={!totals || totals.headcount === 0}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-3 text-sm font-semibold text-slate-700 disabled:opacity-60"
          >
            {t.payroll.exportCsv}
          </button>
        </div>
      </div>

      {totals && totals.headcount > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {(
            [
              [t.payroll.reportHeadcount, String(totals.headcount)],
              [t.payroll.base, money(totals.base)],
              [t.payroll.bonus, money(totals.bonus)],
              [t.payroll.advances, money(totals.advances)],
              [t.payroll.deductions, money(totals.deductions)],
              [t.payroll.net, money(totals.net)],
            ] as const
          ).map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-3"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {label}
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{value}</p>
            </div>
          ))}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {saved ? <p className="text-sm text-emerald-700">{t.payroll.saved}</p> : null}
      {whatsappNote ? <p className="text-sm text-emerald-700">{whatsappNote}</p> : null}

      {loading ? (
        <p className="text-sm text-slate-500">{t.common.loading}</p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {t.payroll.empty}
        </p>
      ) : visibleRows.length === 0 ? (
        <p className="rounded-xl border border-[var(--erp-border)] bg-white px-4 py-8 text-center text-sm text-slate-500">
          {t.payroll.emptyStore}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--erp-border)] bg-white">
          <table className="min-w-[1040px] w-full text-sm">
            <thead className="bg-slate-50 text-start text-slate-600">
              <tr>
                <th className="px-3 py-3 text-start font-medium">{t.payroll.employee}</th>
                <th className="px-3 py-3 text-start font-medium">{t.payroll.base}</th>
                <th className="px-3 py-3 text-start font-medium">{t.payroll.bonus}</th>
                <th className="px-3 py-3 text-start font-medium">{t.payroll.advances}</th>
                <th className="px-3 py-3 text-start font-medium">{t.payroll.deductions}</th>
                <th className="px-3 py-3 text-start font-medium">{t.payroll.net}</th>
                <th className="px-3 py-3 text-start font-medium">{t.payroll.slip}</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const base = parseMoney(row.base);
                const bonus = parseMoney(row.bonus);
                const advances = parseMoney(row.advances);
                const deductions = parseMoney(row.deductions);
                const net =
                  base === null || bonus === null || advances === null || deductions === null
                    ? "—"
                    : money(netPay(base, bonus, advances, deductions));
                const name = dir === "rtl" && row.nameAr ? row.nameAr : row.nameEn;
                return (
                  <tr key={row.employeeId} className="border-t border-[var(--erp-border)]">
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">{name}</p>
                      <p className="text-xs text-slate-500">{row.employeeCode ?? "—"}</p>
                    </td>
                    {(["base", "bonus", "advances", "deductions"] as const).map((field) => (
                      <td key={field} className="px-3 py-3">
                        <input
                          inputMode="decimal"
                          value={row[field]}
                          onChange={(event) => patch(row.employeeId, field, event.target.value)}
                          aria-label={`${name} ${t.payroll[field]}`}
                          className="min-h-11 w-28 rounded-xl border border-[var(--erp-border)] px-3 text-base tabular-nums outline-none ring-[var(--erp-primary)] focus:ring-2"
                        />
                      </td>
                    ))}
                    <td className="px-3 py-3 font-semibold tabular-nums text-slate-900">{net}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void downloadSlip(row)}
                          disabled={!row.saved || slippingId === row.employeeId}
                          className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-semibold text-slate-700 disabled:opacity-60"
                        >
                          {t.payroll.slip}
                        </button>
                        {row.phone?.trim() ? (
                          <button
                            type="button"
                            onClick={() => void openWhatsAppSlip(row)}
                            disabled={!row.saved || whatsappId === row.employeeId}
                            className={`min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60 ${
                              row.email?.trim()
                                ? "border border-[var(--erp-border)] text-slate-700"
                                : "bg-emerald-600 text-white"
                            }`}
                          >
                            {whatsappId === row.employeeId
                              ? t.common.loading
                              : t.payroll.whatsappSlip}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="border-t border-[var(--erp-border)] p-4">
            <button
              type="button"
              onClick={() => void onSave()}
              disabled={saving}
              className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? t.common.loading : t.payroll.save}
            </button>
          </div>
        </div>
      )}

      {warning ? (
        <PayrollOverwriteWarning
          period={`${monthLabel(month)} ${year}`}
          onClose={() => setWarning(false)}
          onContinue={() => void generate()}
        />
      ) : null}
    </div>
  );
}

function PayrollOverwriteWarning({
  period,
  onClose,
  onContinue,
}: {
  period: string;
  onClose: () => void;
  onContinue: () => void;
}) {
  const { t } = useLanguage();
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, false);

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby="payroll-warning-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 id="payroll-warning-title" className="text-lg font-semibold text-slate-900">
          {t.payroll.warningTitle}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {t.payroll.warningBody.replace("{period}", period)}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.payroll.cancel}
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white"
          >
            {t.payroll.continue}
          </button>
        </div>
      </div>
    </div>
  );
}
