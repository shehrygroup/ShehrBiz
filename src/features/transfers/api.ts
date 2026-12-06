import { createClient } from "@/lib/supabase/client";
import { isEmployeeApproved } from "@/features/employees/eligibility";
import type { EmployeeTransfer, TransferEmployee, TransferShop } from "./types";

const transferColumns = `
  id, employee_id, from_store_id, to_store_id, transferred_at, notes,
  employee:employees!employee_transfers_employee_id_fkey(id, employee_code, name_en, name_ar, store_id, employment_status),
  from_store:stores!employee_transfers_from_store_id_fkey(id, store_code, name_en, name_ar),
  to_store:stores!employee_transfers_to_store_id_fkey(id, store_code, name_en, name_ar)
`;

function asShop(value: unknown): TransferShop | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const shop = row as TransferShop;
  if (!shop.id || !shop.name_en) return null;
  return shop;
}

function asEmployee(value: unknown): TransferEmployee | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const employee = row as TransferEmployee;
  if (!employee.id || !employee.name_en) return null;
  return employee;
}

function asTransfer(row: Record<string, unknown>): EmployeeTransfer {
  return {
    id: String(row.id),
    employee_id: String(row.employee_id),
    from_store_id: row.from_store_id ? String(row.from_store_id) : null,
    to_store_id: row.to_store_id ? String(row.to_store_id) : null,
    transferred_at: String(row.transferred_at),
    notes: row.notes ? String(row.notes) : null,
    employee: asEmployee(row.employee),
    from_store: asShop(row.from_store),
    to_store: asShop(row.to_store),
  };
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

export async function listTransferShops(): Promise<TransferShop[]> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("list_transfer_shop_options");
  if (error) throw error;
  return (data ?? []) as TransferShop[];
}

export async function listStoreEmployees(storeId: string): Promise<TransferEmployee[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_code, name_en, name_ar, store_id, employment_status, approval_status")
    .eq("store_id", storeId)
    .eq("approval_status", "approved")
    .in("employment_status", ["active", "inactive"])
    .is("deleted_at", null)
    .order("name_en", { ascending: true });
  if (error) throw error;
  return (data ?? [])
    .filter((employee) => isEmployeeApproved(employee.approval_status)) as TransferEmployee[];
}

export async function listStatusEmployees(storeId: string): Promise<TransferEmployee[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_code, name_en, name_ar, store_id, employment_status, approval_status")
    .eq("store_id", storeId)
    .eq("approval_status", "approved")
    .in("employment_status", ["active", "inactive", "terminated"])
    .is("deleted_at", null)
    .order("name_en", { ascending: true });
  if (error) throw error;
  return (data ?? [])
    .filter((employee) => isEmployeeApproved(employee.approval_status)) as TransferEmployee[];
}

export async function listTransfersForStore(storeId: string): Promise<EmployeeTransfer[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .rpc("list_store_employee_transfers", { p_store_id: storeId });
  if (error) throw error;
  return (data ?? []).map((row: Record<string, unknown>) =>
    asTransfer(row),
  );
}

export async function listTransfersForEmployee(employeeId: string): Promise<EmployeeTransfer[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employee_transfers")
    .select(transferColumns)
    .eq("employee_id", employeeId)
    .order("transferred_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => asTransfer(row as Record<string, unknown>));
}

export async function transferEmployee(input: {
  employeeId: string;
  toStoreId: string;
  notes: string;
}): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc("transfer_employee", {
    p_employee_id: input.employeeId,
    p_to_store_id: input.toStoreId,
    p_notes: input.notes.trim() || null,
  });
  if (error) throw error;
}

export async function updateEmployeeStatus(input: {
  employeeId: string;
  storeId: string;
  employmentStatus: "active" | "inactive" | "terminated";
}): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .update({ employment_status: input.employmentStatus })
    .eq("id", input.employeeId)
    .eq("store_id", input.storeId)
    .eq("approval_status", "approved")
    .in("employment_status", ["active", "inactive", "terminated"])
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("employee_not_found");
}
