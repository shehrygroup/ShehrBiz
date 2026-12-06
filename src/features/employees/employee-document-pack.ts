import { formatDualDate } from "@/lib/dates/hijri";
import type { Employee } from "./types";

export type EmployeeDocLabels = {
  profileTitle: string;
  packTitle: string;
  code: string;
  nameEn: string;
  nameAr: string;
  shop: string;
  job: string;
  phone: string;
  email: string;
  joining: string;
  iqama: string;
  iqamaExpiry: string;
  baladiyaExpiry: string;
  bank: string;
  bankCode: string;
  iban: string;
  employer: string;
  employerPhone: string;
  careOf: string;
  passport: string;
  iqamaCard: string;
  baladiyaCard: string;
  missing: string;
};

export type ProfileFact = {
  key: string;
  label: string;
  value: string;
};

export type MandoobSlot = "passport" | "iqama" | "baladiya";

export type MandoobPagePlan = {
  slot: MandoobSlot;
  title: string;
  objectKey: string | null;
  missingLabel: string;
};

export type MandoobResolvedPage = MandoobPagePlan & {
  imageSrc: string | null;
  missing: boolean;
};

const EMPTY = "—";

export function canExportEmployeeDocuments(role: string | null | undefined): boolean {
  return role === "admin";
}

export function employeeDocumentFilename(
  kind: "profile" | "mandoob",
  code: string | null,
  id: string,
): string {
  const slug = (code ?? id).toLowerCase().replace(/[^a-z0-9]+/g, "") || "employee";
  return kind === "profile" ? `employee-profile-${slug}` : `mandoob-pack-${slug}`;
}

function text(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  return trimmed || EMPTY;
}

function dualDate(value: string | null, locale: "en" | "ar"): string {
  const day = value?.slice(0, 10) ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return text(value);
  try {
    return formatDualDate(`${day}T12:00:00`, locale);
  } catch {
    return day;
  }
}

function storeLabel(employee: Employee, locale: "en" | "ar"): string {
  const shop = employee.store;
  if (!shop) return EMPTY;
  const name = locale === "ar" && shop.name_ar?.trim() ? shop.name_ar : shop.name_en;
  if (shop.store_code && name) return `${shop.store_code} · ${name}`;
  return text(shop.store_code || name);
}

export function buildEmployeeProfileFacts(
  employee: Employee,
  labels: EmployeeDocLabels,
  options: { includeBank: boolean; locale: "en" | "ar" },
): ProfileFact[] {
  const facts: ProfileFact[] = [
    { key: "nameEn", label: labels.nameEn, value: text(employee.name_en) },
    { key: "nameAr", label: labels.nameAr, value: text(employee.name_ar) },
    { key: "code", label: labels.code, value: text(employee.employee_code) },
    { key: "shop", label: labels.shop, value: storeLabel(employee, options.locale) },
    { key: "job", label: labels.job, value: text(employee.job_position) },
    { key: "phone", label: labels.phone, value: text(employee.phone) },
    { key: "email", label: labels.email, value: text(employee.email) },
    { key: "joining", label: labels.joining, value: dualDate(employee.date_of_joining, options.locale) },
    { key: "iqama", label: labels.iqama, value: text(employee.iqama_number) },
    { key: "iqamaExpiry", label: labels.iqamaExpiry, value: dualDate(employee.saudi_id_expiry, options.locale) },
    { key: "baladiyaExpiry", label: labels.baladiyaExpiry, value: dualDate(employee.baladiya_expiry, options.locale) },
  ];

  if (options.includeBank) {
    facts.push(
      { key: "bank", label: labels.bank, value: text(employee.bank_name) },
      { key: "bankCode", label: labels.bankCode, value: text(employee.bank_code) },
      { key: "iban", label: labels.iban, value: text(employee.iban) },
    );
  }

  if (employee.is_external) {
    facts.push(
      { key: "employer", label: labels.employer, value: text(employee.external_employer_name) },
      { key: "employerPhone", label: labels.employerPhone, value: text(employee.external_employer_phone) },
      { key: "careOf", label: labels.careOf, value: text(employee.care_of_details) },
    );
  }

  return facts;
}

export function buildMandoobPackPlan(
  employee: Pick<Employee, "photo_key" | "saudi_id_key" | "baladiya_key">,
  labels: Pick<EmployeeDocLabels, "passport" | "iqamaCard" | "baladiyaCard" | "missing">,
): MandoobPagePlan[] {
  const slots: Array<[MandoobSlot, string, string | null]> = [
    ["passport", labels.passport, employee.photo_key],
    ["iqama", labels.iqamaCard, employee.saudi_id_key],
    ["baladiya", labels.baladiyaCard, employee.baladiya_key],
  ];
  return slots.map(([slot, title, objectKey]) => ({
    slot,
    title,
    objectKey: objectKey?.trim() || null,
    missingLabel: `${title}: ${labels.missing}`,
  }));
}

/** A page is printable as an image only when the key exists and the fetch returned bytes. */
export function resolveMandoobPage(
  plan: MandoobPagePlan,
  imageSrc: string | null,
): MandoobResolvedPage {
  const src = plan.objectKey && imageSrc?.trim() ? imageSrc : null;
  return { ...plan, imageSrc: src, missing: src === null };
}
