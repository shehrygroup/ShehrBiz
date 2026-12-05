import { fetchBusinessDate } from "@/lib/riyadh-date";
import { createClient } from "@/lib/supabase/client";
import { isEmployeeApproved } from "@/features/employees/eligibility";
import { ADVANCE_METHODS, type Advance, type AdvanceEmployee, type AdvanceMethod } from "./types";

const columns = `
  id, employee_id, store_id, amount, advance_date, payment_method, notes,
  employee:employees!employee_advances_employee_id_fkey(id, employee_code, name_en, name_ar)
`;

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asMethod(value: unknown): AdvanceMethod {
  const name = String(value ?? "");
  return ADVANCE_METHODS.find((item) => item === name) ?? "Cash";
}

function asEmployee(value: unknown): AdvanceEmployee | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const employee = row as AdvanceEmployee;
  if (!employee.id || !employee.name_en) return null;
  return employee;
}

function asAdvance(row: Record<string, unknown>): Advance {
  return {
    id: String(row.id),
    employee_id: String(row.employee_id),
    store_id: row.store_id ? String(row.store_id) : null,
    amount: num(row.amount),
    advance_date: String(row.advance_date),
    payment_method: asMethod(row.payment_method),
    notes: row.notes ? String(row.notes) : null,
    employee: asEmployee(row.employee),
  };
}

export async function currentAdvanceDate(): Promise<string> {
  const supabase = createClient();
  return fetchBusinessDate(supabase);
}

export async function getAssignedShopId(): Promise<string | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase
    .from("user_profiles")
    .select("assigned_store_id")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  return data?.assigned_store_id ? String(data.assigned_store_id) : null;
}

export async function listShopEmployees(storeId: string): Promise<AdvanceEmployee[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_code, name_en, name_ar, approval_status")
    .eq("store_id", storeId)
    .eq("employment_status", "active")
    .eq("approval_status", "approved")
    .is("deleted_at", null)
    .order("name_en", { ascending: true });
  if (error) throw error;
  return (data ?? [])
    .filter((employee) => isEmployeeApproved(employee.approval_status)) as AdvanceEmployee[];
}

export async function listAdvances(filter: { storeId?: string; employeeId?: string; date?: string }): Promise<Advance[]> {
  const supabase = createClient();
  let query = supabase.from("employee_advances").select(columns).is("deleted_at", null).order("advance_date", { ascending: false });
  if (filter.storeId) query = query.eq("store_id", filter.storeId);
  if (filter.employeeId) query = query.eq("employee_id", filter.employeeId);
  if (filter.date) query = query.eq("advance_date", filter.date);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => asAdvance(row as Record<string, unknown>));
}

export async function saveAdvance(input: {
  employeeId: string;
  storeId: string;
  amount: number;
  paymentMethod: AdvanceMethod;
  notes: string;
}): Promise<Advance> {
  if (
    !input.employeeId?.trim() ||
    !input.storeId?.trim() ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0 ||
    !ADVANCE_METHODS.includes(input.paymentMethod)
  ) {
    throw new Error("invalid_advance");
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("employee_advances")
    .insert({
      employee_id: input.employeeId,
      store_id: input.storeId,
      amount: input.amount,
      payment_method: input.paymentMethod,
      notes: input.notes.trim() || null,
      created_by: user?.id ?? null,
    })
    .select(columns)
    .single();
  if (error) throw error;
  return asAdvance(data as Record<string, unknown>);
}

export async function archiveAdvance(id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employee_advances")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("advance_not_found");
}
