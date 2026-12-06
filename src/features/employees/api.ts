import { createClient } from "@/lib/supabase/client";
import {
  EXPORT_LIST_CAP,
  normalizeListPage,
  orIlikeColumns,
  sliceListPage,
  type ListExportResult,
  type ListPageParams,
  type ListPageResult,
} from "@/lib/list-page";
import { mergeJobRoles } from "./job-roles";
import type {
  Employee,
  EmployeeCardState,
  EmployeeInput,
  EmploymentStatus,
  PendingEmployeeInput,
  ShopOption,
  StoreEmployeeRef,
} from "./types";

export type EmployeeListFilters = ListPageParams & {
  q?: string;
  employment_status?: EmploymentStatus | "";
  store_id?: string;
};

export type EmployeeExportFilters = Pick<
  EmployeeListFilters,
  "q" | "employment_status" | "store_id"
>;

const columns = `
  id, employee_code, name_en, name_ar, email, date_of_joining, iqama_number,
  bank_name, bank_code, iban, photo_key, phone, address, store_id, job_position,
  saudi_id_key, saudi_id_expiry, baladiya_key, baladiya_expiry,
  is_external, external_employer_name, external_employer_phone,
  care_of_details, approval_status, rejection_reason, employment_status, created_at,
  store:stores!employees_store_id_fkey(id, store_code, name_en, name_ar)
`;

function asShop(value: unknown): ShopOption | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const shop = row as ShopOption;
  if (!shop.id || !shop.name_en) return null;
  return shop;
}

function asEmployee(row: Record<string, unknown>): Employee {
  const { store, ...rest } = row;
  return {
    ...(rest as Omit<Employee, "store">),
    employment_status: rest.employment_status as EmploymentStatus,
    store: asShop(store),
  };
}

export async function listEmployees(
  filters: EmployeeListFilters = {},
): Promise<ListPageResult<Employee>> {
  const supabase = createClient();
  const { page, pageSize, from, to } = normalizeListPage(filters);

  let query = supabase
    .from("employees")
    .select(columns)
    .is("deleted_at", null)
    .order("employee_code", { ascending: true })
    .range(from, to);

  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        [
          "name_en",
          "name_ar",
          "employee_code",
          "phone",
          "email",
          "iqama_number",
          "job_position",
        ],
        needle,
      ),
    );
  }

  if (filters.employment_status) {
    query = query.eq("employment_status", filters.employment_status);
  }
  if (filters.store_id?.trim()) {
    query = query.eq("store_id", filters.store_id.trim());
  }

  const { data, error } = await query;
  if (error) throw error;

  const mapped = (data ?? []).map((row) =>
    asEmployee(row as Record<string, unknown>),
  );
  return sliceListPage(mapped, page, pageSize);
}

export async function listEmployeesForExport(
  filters: EmployeeExportFilters = {},
): Promise<ListExportResult<Employee>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;

  let query = supabase
    .from("employees")
    .select(columns)
    .is("deleted_at", null)
    .order("employee_code", { ascending: true })
    .range(0, cap); // +1 to detect truncation

  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        [
          "name_en",
          "name_ar",
          "employee_code",
          "phone",
          "email",
          "iqama_number",
          "job_position",
        ],
        needle,
      ),
    );
  }
  if (filters.employment_status) {
    query = query.eq("employment_status", filters.employment_status);
  }
  if (filters.store_id?.trim()) {
    query = query.eq("store_id", filters.store_id.trim());
  }

  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) =>
    asEmployee(row as Record<string, unknown>),
  );
  const truncated = mapped.length > cap;
  return {
    rows: truncated ? mapped.slice(0, cap) : mapped,
    truncated,
  };
}

export async function getEmployee(id: string): Promise<Employee | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select(columns)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw error;
  return data ? asEmployee(data as Record<string, unknown>) : null;
}

export async function listShopOptions(): Promise<ShopOption[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stores")
    .select("id, store_code, name_en, name_ar")
    .is("deleted_at", null)
    .order("store_code", { ascending: true });

  if (error) throw error;
  return (data ?? []) as ShopOption[];
}

/** Seed roles ∪ distinct job_position values from active employees. */
export async function listJobRoleOptions(): Promise<string[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("job_position")
    .is("deleted_at", null)
    .not("job_position", "is", null);
  if (error) throw error;
  return mergeJobRoles((data ?? []).map((row) => row.job_position as string | null));
}

function blank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

export function normalizeIban(value: string): string {
  return value.replace(/\s/g, "").toUpperCase();
}

export function invalidIban(value: string): boolean {
  const iban = normalizeIban(value);
  if (!iban) return false;
  return !/^SA\d{22}$/.test(iban);
}

export function whatsAppUrl(phone: string | null | undefined): string | null {
  const digits = phone?.replace(/\D/g, "") ?? "";
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}`;
}

export function mailUrl(email: string | null | undefined): string | null {
  const trimmed = email?.trim() ?? "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return `mailto:${trimmed}`;
}

function employeeDetailsPayload(input: PendingEmployeeInput) {
  const external = input.is_external;
  return {
    name_en: input.name_en.trim(),
    name_ar: blank(input.name_ar),
    email: blank(input.email),
    date_of_joining: blank(input.date_of_joining),
    iqama_number: blank(input.iqama_number),
    bank_name: blank(input.bank_name),
    bank_code: blank(input.bank_code),
    iban: blank(normalizeIban(input.iban)),
    phone: blank(input.phone),
    address: blank(input.address),
    job_position: blank(input.job_position),
    saudi_id_expiry: blank(input.saudi_id_expiry),
    baladiya_expiry: blank(input.baladiya_expiry),
    is_external: external,
    external_employer_name: external ? blank(input.external_employer_name) : null,
    external_employer_phone: external ? blank(input.external_employer_phone) : null,
    care_of_details: external ? blank(input.care_of_details) : null,
    employment_status: input.employment_status,
  };
}

export async function saveEmployee(input: EmployeeInput, id?: string): Promise<Employee> {
  const supabase = createClient();
  const payload = {
    ...employeeDetailsPayload(input),
    store_id: input.store_id || null,
    ...(id ? {} : { approval_status: "pending" as const }),
  };

  const query = id
    ? supabase.from("employees").update(payload).eq("id", id)
    : supabase.from("employees").insert(payload);

  const { data, error } = await query.select(columns).single();
  if (error) throw error;
  return asEmployee(data as Record<string, unknown>);
}

export async function archiveEmployee(id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("employee_not_found");
}

export async function updateEmployeePhoto(
  id: string,
  photoKey: string,
): Promise<Employee> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .update({ photo_key: photoKey })
    .eq("id", id)
    .select(columns)
    .single();
  if (error) throw error;
  return asEmployee(data as Record<string, unknown>);
}

export async function getMyAssignedStore(): Promise<ShopOption | null> {
  const supabase = createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("assigned_store_id")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile?.assigned_store_id) return null;

  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select("id, store_code, name_en, name_ar")
    .eq("id", profile.assigned_store_id)
    .is("deleted_at", null)
    .maybeSingle();
  if (storeError) throw storeError;
  return (store as ShopOption | null) ?? null;
}

export async function submitPendingEmployee(
  input: PendingEmployeeInput,
  storeId: string,
): Promise<Employee> {
  const supabase = createClient();
  const payload = {
    ...employeeDetailsPayload(input),
    store_id: storeId,
    approval_status: "pending" as const,
    rejection_reason: null,
  };

  const { data, error } = await supabase
    .from("employees")
    .insert(payload)
    .select(columns)
    .single();
  if (error) throw error;
  return asEmployee(data as Record<string, unknown>);
}

export type ApprovalListFilters = ListPageParams & {
  q?: string;
};

export async function listEmployeesByApproval(
  status: "pending" | "approved" | "rejected",
  filters: ApprovalListFilters = {},
): Promise<ListPageResult<Employee>> {
  const supabase = createClient();
  const { page, pageSize, from, to } = normalizeListPage(filters);
  let query = supabase
    .from("employees")
    .select(columns)
    .eq("approval_status", status)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, to);

  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        ["name_en", "name_ar", "employee_code", "phone", "email", "job_position"],
        needle,
      ),
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asEmployee(row as Record<string, unknown>));
  return sliceListPage(mapped, page, pageSize);
}

export async function listEmployeesByApprovalForExport(
  status: "pending" | "approved" | "rejected",
  filters: Omit<ApprovalListFilters, "page" | "pageSize"> = {},
): Promise<ListExportResult<Employee>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;
  let query = supabase
    .from("employees")
    .select(columns)
    .eq("approval_status", status)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(0, cap);

  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        ["name_en", "name_ar", "employee_code", "phone", "email", "job_position"],
        needle,
      ),
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asEmployee(row as Record<string, unknown>));
  const truncated = mapped.length > cap;
  return { rows: truncated ? mapped.slice(0, cap) : mapped, truncated };
}

export async function approveEmployee(
  id: string,
  baseSalary: number,
): Promise<void> {
  if (!Number.isFinite(baseSalary) || baseSalary <= 0) {
    throw new Error("invalid_salary");
  }

  const supabase = createClient();
  const { error } = await supabase.rpc("approve_employee_with_salary", {
    p_employee_id: id,
    p_base_salary: baseSalary,
  });
  if (error) throw error;
}

export async function rejectEmployee(
  id: string,
  reason: string,
): Promise<Employee> {
  const trimmed = reason.trim();
  if (!trimmed) throw new Error("invalid_reason");

  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .update({
      approval_status: "rejected",
      rejection_reason: trimmed,
    })
    .eq("id", id)
    .eq("approval_status", "pending")
    .is("deleted_at", null)
    .select(columns)
    .single();
  if (error) throw error;
  return asEmployee(data as Record<string, unknown>);
}

export async function listStoreEmployees(storeId: string): Promise<StoreEmployeeRef[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_code, name_en, name_ar")
    .eq("store_id", storeId)
    .eq("employment_status", "active")
    .eq("approval_status", "approved")
    .is("deleted_at", null)
    .order("employee_code", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: String(row.id),
    employee_code: row.employee_code ? String(row.employee_code) : null,
    name_en: String(row.name_en),
    name_ar: row.name_ar ? String(row.name_ar) : null,
  }));
}

export async function getEmployeeCardState(id: string): Promise<EmployeeCardState | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("saudi_id_key, saudi_id_expiry, baladiya_key, baladiya_expiry")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    saudi_id_key: data.saudi_id_key ? String(data.saudi_id_key) : null,
    saudi_id_expiry: data.saudi_id_expiry ? String(data.saudi_id_expiry) : null,
    baladiya_key: data.baladiya_key ? String(data.baladiya_key) : null,
    baladiya_expiry: data.baladiya_expiry ? String(data.baladiya_expiry) : null,
  };
}

export async function updateEmployeeCards(
  id: string,
  input: {
    saudi_id_expiry: string;
    baladiya_expiry: string;
    saudi_id_key?: string | null;
    baladiya_key?: string | null;
  },
): Promise<EmployeeCardState> {
  const response = await fetch("/api/r2/replace-employee-cards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      employeeId: id,
      saudi_id_expiry: input.saudi_id_expiry.trim() || null,
      baladiya_expiry: input.baladiya_expiry.trim() || null,
      ...(input.saudi_id_key !== undefined ? { saudi_id_key: input.saudi_id_key } : {}),
      ...(input.baladiya_key !== undefined ? { baladiya_key: input.baladiya_key } : {}),
    }),
  });
  const payload = (await response.json()) as {
    card?: Omit<EmployeeCardState, "cleanup_pending">;
    cleanupPending?: boolean;
    error?: string;
  };
  if (!response.ok || !payload.card) {
    throw new Error(payload.error || "Could not update employee cards");
  }
  const data = payload.card;
  return {
    saudi_id_key: data.saudi_id_key ? String(data.saudi_id_key) : null,
    saudi_id_expiry: data.saudi_id_expiry ? String(data.saudi_id_expiry) : null,
    baladiya_key: data.baladiya_key ? String(data.baladiya_key) : null,
    baladiya_expiry: data.baladiya_expiry ? String(data.baladiya_expiry) : null,
    cleanup_pending: Boolean(payload.cleanupPending),
  };
}

/** @deprecated Prefer updateEmployeeCards */
export async function updateCardExpiries(
  id: string,
  input: {
    saudiIdExpiry: string;
    baladiyaExpiry: string;
    saudiIdKey?: string | null;
    baladiyaKey?: string | null;
  },
): Promise<EmployeeCardState> {
  return updateEmployeeCards(id, {
    saudi_id_expiry: input.saudiIdExpiry,
    baladiya_expiry: input.baladiyaExpiry,
    saudi_id_key: input.saudiIdKey,
    baladiya_key: input.baladiyaKey,
  });
}
