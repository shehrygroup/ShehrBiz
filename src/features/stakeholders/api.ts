import { createClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/fetch-all";
import {
  EXPORT_LIST_CAP,
  normalizeListPage,
  orIlikeColumns,
  sliceListPage,
  type ListExportResult,
  type ListPageParams,
  type ListPageResult,
} from "@/lib/list-page";
import { round2 } from "./calc";
import { TXN_TYPES } from "./types";
import type {
  ShopOption,
  Stakeholder,
  StakeholderInput,
  StakeholderTxn,
  StakeholderTxnInput,
  TxnType,
} from "./types";

const stakeholderColumns = `
  id, name_en, name_ar, role, contact_phone, contact_email, id_details,
  associated_store_ids, created_at
`;

const txnColumns = `
  id, stakeholder_id, txn_type, amount, txn_date, notes, created_at
`;

function blank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function asTxnType(value: unknown): TxnType {
  const raw = String(value);
  return (TXN_TYPES as readonly string[]).includes(raw) ? (raw as TxnType) : "Capital";
}

function asIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(String).filter(Boolean);
}

function asStakeholder(row: Record<string, unknown>): Stakeholder {
  return {
    id: String(row.id),
    name_en: String(row.name_en ?? ""),
    name_ar: row.name_ar ? String(row.name_ar) : null,
    role: row.role ? String(row.role) : null,
    contact_phone: row.contact_phone ? String(row.contact_phone) : null,
    contact_email: row.contact_email ? String(row.contact_email) : null,
    id_details: row.id_details ? String(row.id_details) : null,
    associated_store_ids: asIds(row.associated_store_ids),
    created_at: String(row.created_at ?? ""),
  };
}

function asTxn(row: Record<string, unknown>): StakeholderTxn {
  return {
    id: String(row.id),
    stakeholder_id: String(row.stakeholder_id),
    txn_type: asTxnType(row.txn_type),
    amount: num(row.amount),
    txn_date: String(row.txn_date),
    notes: row.notes ? String(row.notes) : null,
    created_at: String(row.created_at ?? ""),
  };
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

export type StakeholderListFilters = ListPageParams & {
  q?: string;
};

export async function listStakeholders(
  filters: StakeholderListFilters = {},
): Promise<ListPageResult<Stakeholder>> {
  const supabase = createClient();
  const { page, pageSize, from, to } = normalizeListPage(filters);
  let query = supabase
    .from("stakeholders")
    .select(stakeholderColumns)
    .is("deleted_at", null)
    .order("name_en", { ascending: true })
    .range(from, to);
  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        ["name_en", "name_ar", "role", "contact_phone", "contact_email", "id_details"],
        needle,
      ),
    );
  }
  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asStakeholder(row as Record<string, unknown>));
  return sliceListPage(mapped, page, pageSize);
}

export async function listStakeholdersForExport(
  filters: Omit<StakeholderListFilters, "page" | "pageSize"> = {},
): Promise<ListExportResult<Stakeholder>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;
  let query = supabase
    .from("stakeholders")
    .select(stakeholderColumns)
    .is("deleted_at", null)
    .order("name_en", { ascending: true })
    .range(0, cap);
  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        ["name_en", "name_ar", "role", "contact_phone", "contact_email", "id_details"],
        needle,
      ),
    );
  }
  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asStakeholder(row as Record<string, unknown>));
  const truncated = mapped.length > cap;
  return { rows: truncated ? mapped.slice(0, cap) : mapped, truncated };
}

export async function saveStakeholder(
  input: StakeholderInput,
  id?: string,
): Promise<Stakeholder> {
  if (!input.name_en?.trim()) throw new Error("stakeholder_name_required");
  const supabase = createClient();
  const payload = {
    name_en: input.name_en.trim(),
    name_ar: blank(input.name_ar),
    role: blank(input.role),
    contact_phone: blank(input.contact_phone),
    contact_email: blank(input.contact_email),
    id_details: blank(input.id_details),
    associated_store_ids: input.associated_store_ids,
  };

  if (id) {
    const { data, error } = await supabase
      .from("stakeholders")
      .update(payload)
      .eq("id", id)
      .select(stakeholderColumns)
      .single();
    if (error) throw error;
    return asStakeholder(data as Record<string, unknown>);
  }

  const { data, error } = await supabase
    .from("stakeholders")
    .insert(payload)
    .select(stakeholderColumns)
    .single();
  if (error) throw error;
  return asStakeholder(data as Record<string, unknown>);
}

export async function softDeleteStakeholder(id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stakeholders")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("stakeholder_not_found");
}

export async function listTransactions(stakeholderId: string): Promise<StakeholderTxn[]> {
  const supabase = createClient();
  const data = await fetchAllPages(async (from, to) =>
    await supabase
      .from("stakeholder_transactions")
      .select(txnColumns)
      .eq("stakeholder_id", stakeholderId)
      .is("deleted_at", null)
      .order("txn_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
  );
  return data.map((row) => asTxn(row as Record<string, unknown>));
}

export async function addTransaction(input: StakeholderTxnInput): Promise<StakeholderTxn> {
  if (
    !input.stakeholder_id?.trim() ||
    !input.txn_date?.trim() ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0 ||
    !["Capital", "Investment", "Drawing", "Payout"].includes(input.txn_type)
  ) {
    throw new Error("invalid_stakeholder_transaction");
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("stakeholder_transactions")
    .insert({
      stakeholder_id: input.stakeholder_id,
      txn_type: input.txn_type,
      amount: round2(Math.abs(input.amount)),
      txn_date: input.txn_date,
      notes: blank(input.notes),
      created_by: user?.id ?? null,
    })
    .select(txnColumns)
    .single();
  if (error) throw error;
  return asTxn(data as Record<string, unknown>);
}

export async function deleteTransaction(id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stakeholder_transactions")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("stakeholder_transaction_not_found");
}
