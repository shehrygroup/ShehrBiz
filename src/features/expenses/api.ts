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
import { fetchBusinessDate } from "@/lib/riyadh-date";
import { roundMoney } from "./calc";
import { EXPENSE_CATEGORIES, EXPENSE_METHODS } from "./types";
import type {
  Expense,
  ExpenseCategory,
  ExpenseInput,
  ExpenseMethod,
  ShopRef,
} from "./types";

const columns = `
  id, store_id, category, expense_date, payment_method, amount, receipt_key, notes, created_at,
  store:stores!expenses_store_id_fkey(id, store_code, name_en, name_ar)
`;

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asShop(value: unknown): ShopRef | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const shop = row as ShopRef;
  if (!shop.id || !shop.name_en) return null;
  return shop;
}

function asCategory(value: unknown): ExpenseCategory {
  const raw = String(value);
  return (EXPENSE_CATEGORIES as readonly string[]).includes(raw)
    ? (raw as ExpenseCategory)
    : "Other";
}

function asMethod(value: unknown): ExpenseMethod {
  const raw = String(value ?? "");
  return (EXPENSE_METHODS as readonly string[]).includes(raw) ? (raw as ExpenseMethod) : "Cash";
}

function asExpense(row: Record<string, unknown>): Expense {
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    category: asCategory(row.category),
    expense_date: String(row.expense_date),
    payment_method: asMethod(row.payment_method),
    amount: num(row.amount),
    receipt_key: row.receipt_key ? String(row.receipt_key) : null,
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at ?? ""),
    store: asShop(row.store),
  };
}

export async function currentExpenseDate(): Promise<string> {
  const supabase = createClient();
  return fetchBusinessDate(supabase);
}

export async function listShops(): Promise<ShopRef[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stores")
    .select("id, store_code, name_en, name_ar")
    .is("deleted_at", null)
    .order("store_code", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ShopRef[];
}

export async function getAssignedShop(): Promise<ShopRef | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("user_profiles")
    .select(
      "store:stores!user_profiles_assigned_store_id_fkey(id, store_code, name_en, name_ar)",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  return asShop(data?.store);
}

export type ExpenseListFilters = ListPageParams & {
  storeId?: string;
  fromDate?: string;
  toDate?: string;
  q?: string;
};

export async function listExpenses(
  filters: ExpenseListFilters = {},
): Promise<ListPageResult<Expense>> {
  const supabase = createClient();
  const { page, pageSize, from, to } = normalizeListPage(filters);
  let query = supabase
    .from("expenses")
    .select(columns)
    .is("deleted_at", null)
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (filters.storeId) query = query.eq("store_id", filters.storeId);
  if (filters.fromDate) query = query.gte("expense_date", filters.fromDate);
  if (filters.toDate) query = query.lte("expense_date", filters.toDate);
  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(orIlikeColumns(["notes", "category", "payment_method"], needle));
  }

  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asExpense(row as Record<string, unknown>));
  return sliceListPage(mapped, page, pageSize);
}

export async function listExpensesForExport(
  filters: Omit<ExpenseListFilters, "page" | "pageSize"> = {},
): Promise<ListExportResult<Expense>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;
  let query = supabase
    .from("expenses")
    .select(columns)
    .is("deleted_at", null)
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(0, cap);

  if (filters.storeId) query = query.eq("store_id", filters.storeId);
  if (filters.fromDate) query = query.gte("expense_date", filters.fromDate);
  if (filters.toDate) query = query.lte("expense_date", filters.toDate);
  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(orIlikeColumns(["notes", "category", "payment_method"], needle));
  }

  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asExpense(row as Record<string, unknown>));
  const truncated = mapped.length > cap;
  return { rows: truncated ? mapped.slice(0, cap) : mapped, truncated };
}

export async function saveExpense(input: ExpenseInput, id?: string): Promise<Expense> {
  if (
    !input.store_id?.trim() ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0 ||
    !EXPENSE_CATEGORIES.includes(input.category) ||
    !EXPENSE_METHODS.includes(input.payment_method)
  ) {
    throw new Error("invalid_expense");
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const payload: Record<string, unknown> = {
    store_id: input.store_id,
    category: input.category,
    payment_method: input.payment_method,
    amount: roundMoney(Math.max(0, input.amount)),
    notes: input.notes.trim() || null,
    ...(id ? {} : { created_by: user?.id ?? null }),
  };
  if (input.expense_date) payload.expense_date = input.expense_date;

  const query = id
    ? supabase.from("expenses").update(payload).eq("id", id)
    : supabase.from("expenses").insert(payload);

  const { data, error } = await query.select(columns).single();
  if (error) throw error;
  return asExpense(data as Record<string, unknown>);
}

export async function updateExpenseReceipt(id: string, receiptKey: string): Promise<Expense> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("expenses")
    .update({ receipt_key: receiptKey })
    .eq("id", id)
    .select(columns)
    .single();
  if (error) throw error;
  return asExpense(data as Record<string, unknown>);
}

export async function deleteExpense(id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("expenses")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("expense_not_found");
}

export async function archiveExpense(id: string): Promise<void> {
  return deleteExpense(id);
}
