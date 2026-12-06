import { createClient } from "@/lib/supabase/client";
import { netPay, periodBounds, prorataBase, round2 } from "./calc";
import type { PayrollDraft, PayrollEmployee, PayrollShop, SalaryRow } from "./types";

const employeeColumns =
  "id, employee_code, name_en, name_ar, iqama_number, bank_name, bank_code, iban, date_of_joining, phone, email, store_id, store:stores!employees_store_id_fkey(store_code, name_en, name_ar)";

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asShop(value: unknown): {
  store_code: string | null;
  name_en: string | null;
  name_ar: string | null;
} | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const shop = row as Record<string, unknown>;
  return {
    store_code: shop.store_code ? String(shop.store_code) : null,
    name_en: shop.name_en ? String(shop.name_en) : null,
    name_ar: shop.name_ar ? String(shop.name_ar) : null,
  };
}

function asEmployee(row: Record<string, unknown>): PayrollEmployee {
  const shop = asShop(row.store);
  return {
    id: String(row.id),
    employee_code: row.employee_code ? String(row.employee_code) : null,
    name_en: String(row.name_en ?? ""),
    name_ar: row.name_ar ? String(row.name_ar) : null,
    iqama_number: row.iqama_number ? String(row.iqama_number) : null,
    bank_name: row.bank_name ? String(row.bank_name) : null,
    bank_code: row.bank_code ? String(row.bank_code) : null,
    iban: row.iban ? String(row.iban) : null,
    date_of_joining: row.date_of_joining ? String(row.date_of_joining) : null,
    phone: row.phone ? String(row.phone) : null,
    email: row.email ? String(row.email) : null,
    store_id: row.store_id ? String(row.store_id) : null,
    store_code: shop?.store_code ?? null,
    store_name_en: shop?.name_en ?? null,
    store_name_ar: shop?.name_ar ?? null,
  };
}

function draftFromEmployee(
  employee: PayrollEmployee,
  amounts: {
    base: number;
    bonus: number;
    advances: number;
    deductions: number;
    saved: boolean;
    payrollId?: string | null;
  },
): PayrollDraft {
  return {
    employeeId: employee.id,
    employeeCode: employee.employee_code,
    nameEn: employee.name_en,
    nameAr: employee.name_ar,
    iqama: employee.iqama_number,
    bank: employee.bank_name,
    bankCode: employee.bank_code,
    iban: employee.iban,
    phone: employee.phone,
    email: employee.email,
    storeId: employee.store_id,
    storeCode: employee.store_code,
    storeNameEn: employee.store_name_en,
    storeNameAr: employee.store_name_ar,
    payrollId: amounts.payrollId ?? null,
    base: round2(amounts.base),
    bonus: round2(amounts.bonus),
    advances: round2(amounts.advances),
    deductions: round2(amounts.deductions),
    saved: amounts.saved,
  };
}

async function listEligibleEmployees(): Promise<PayrollEmployee[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select(employeeColumns)
    .eq("approval_status", "approved")
    .eq("employment_status", "active")
    .is("deleted_at", null)
    .order("employee_code", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => asEmployee(row as Record<string, unknown>));
}

async function listSalaries(): Promise<SalaryRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employee_salaries")
    .select("employee_id, base_salary, effective_from")
    .order("effective_from", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    employee_id: String(row.employee_id),
    base_salary: num(row.base_salary),
    effective_from: String(row.effective_from),
  }));
}

async function sumAdvances(start: string, end: string): Promise<Map<string, number>> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employee_advances")
    .select("employee_id, amount")
    .is("deleted_at", null)
    .gte("advance_date", start)
    .lte("advance_date", end);
  if (error) throw error;
  const totals = new Map<string, number>();
  for (const row of data ?? []) {
    const id = String(row.employee_id);
    totals.set(id, round2((totals.get(id) ?? 0) + num(row.amount)));
  }
  return totals;
}

function salaryOn(rows: SalaryRow[], employeeId: string, end: string): number {
  const match = rows.find((row) => row.employee_id === employeeId && row.effective_from <= end);
  return match ? match.base_salary : 0;
}

export async function listSavedPayroll(year: number, month: number): Promise<PayrollDraft[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("monthly_payrolls")
    .select(`
      id, employee_id, base_salary, bonus, advances, deductions,
      employee:employees!monthly_payrolls_employee_id_fkey(${employeeColumns})
    `)
    .eq("period_year", year)
    .eq("period_month", month);
  if (error) throw error;

  return (data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>;
    const embedded = Array.isArray(record.employee) ? record.employee[0] : record.employee;
    if (!embedded || typeof embedded !== "object") return [];
    const employee = asEmployee(embedded as Record<string, unknown>);
    return [draftFromEmployee(employee, {
      base: num(record.base_salary),
      bonus: num(record.bonus),
      advances: num(record.advances),
      deductions: num(record.deductions),
      saved: true,
      payrollId: record.id ? String(record.id) : null,
    })];
  }).sort((a, b) => (a.employeeCode ?? "").localeCompare(b.employeeCode ?? ""));
}

export async function buildDrafts(year: number, month: number): Promise<PayrollDraft[]> {
  const { end, start } = periodBounds(year, month);
  const [employees, salaries, advances] = await Promise.all([
    listEligibleEmployees(),
    listSalaries(),
    sumAdvances(start, end),
  ]);

  return employees.map((employee) => {
    const salary = salaryOn(salaries, employee.id, end);
    return draftFromEmployee(employee, {
      base: prorataBase(salary, employee.date_of_joining, year, month),
      bonus: 0,
      advances: advances.get(employee.id) ?? 0,
      deductions: 0,
      saved: false,
    });
  });
}

export async function listPayrollShops(): Promise<PayrollShop[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stores")
    .select("id, store_code, name_en, name_ar")
    .is("deleted_at", null)
    .order("store_code", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: String(row.id),
    store_code: row.store_code ? String(row.store_code) : null,
    name_en: String(row.name_en ?? ""),
    name_ar: row.name_ar ? String(row.name_ar) : null,
  }));
}

export async function savePayroll(year: number, month: number, rows: PayrollDraft[]): Promise<void> {
  if (rows.length === 0) return;
  if (
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    rows.some(
      (row) =>
        !row.employeeId ||
        !Number.isFinite(row.base) ||
        !Number.isFinite(row.bonus) ||
        !Number.isFinite(row.advances) ||
        !Number.isFinite(row.deductions) ||
        row.base < 0 ||
        row.bonus < 0 ||
        row.advances < 0 ||
        row.deductions < 0 ||
        netPay(row.base, row.bonus, row.advances, row.deductions) < 0,
    )
  ) {
    throw new Error("invalid_payroll");
  }
  const supabase = createClient();
  const payload = rows.map((row) => ({
    employee_id: row.employeeId,
    period_year: year,
    period_month: month,
    base_salary: round2(row.base),
    bonus: round2(row.bonus),
    advances: round2(row.advances),
    deductions: round2(row.deductions),
    net_salary: netPay(row.base, row.bonus, row.advances, row.deductions),
  }));
  const { error } = await supabase
    .from("monthly_payrolls")
    .upsert(payload, { onConflict: "employee_id,period_year,period_month" });
  if (error) throw error;
}
