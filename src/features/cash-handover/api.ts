import { fetchBusinessDate } from "@/lib/riyadh-date";
import { createClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/fetch-all";
import { expectedCash, openingFromHistory, sumAmounts, variance, type PriorDayCash } from "./calc";
import type {
  CashHandover,
  CashRecon,
  HandoverType,
  ShopRef,
} from "./types";

const handoverColumns = `
  id, store_id, handover_date, handover_type, amount, slip_key, notes,
  verified_by_admin, created_at,
  store:stores!cash_handovers_store_id_fkey(id, store_code, name_en, name_ar)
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

function asHandover(row: Record<string, unknown>): CashHandover {
  const type = String(row.handover_type);
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    handover_date: String(row.handover_date),
    handover_type: type === "admin_handover" ? "admin_handover" : "bank_deposit",
    amount: num(row.amount),
    slip_key: row.slip_key ? String(row.slip_key) : null,
    notes: row.notes ? String(row.notes) : null,
    verified_by_admin: Boolean(row.verified_by_admin),
    created_at: String(row.created_at),
    store: asShop(row.store),
  };
}

export async function currentHandoverDate(): Promise<string> {
  const supabase = createClient();
  return fetchBusinessDate(supabase);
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

export async function listShops(): Promise<ShopRef[]> {
  const supabase = createClient();
  const data = await fetchAllPages(async (from, to) =>
    await supabase
      .from("stores")
      .select("id, store_code, name_en, name_ar")
      .is("deleted_at", null)
      .order("store_code", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );
  return data as ShopRef[];
}

export async function listHandovers(filters?: {
  storeId?: string;
  date?: string;
}): Promise<CashHandover[]> {
  const supabase = createClient();
  const data = await fetchAllPages(async (from, to) => {
    let query = supabase
      .from("cash_handovers")
      .select(handoverColumns)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false });
    if (filters?.storeId) query = query.eq("store_id", filters.storeId);
    if (filters?.date) query = query.eq("handover_date", filters.date);
    return await query.range(from, to);
  });
  return data.map((row) => asHandover(row as Record<string, unknown>));
}

async function sumCashSales(storeId: string, date: string): Promise<number> {
  const supabase = createClient();
  const { data: method, error: methodError } = await supabase
    .from("sales_payment_methods")
    .select("id")
    .eq("name", "Cash")
    .maybeSingle();
  if (methodError) throw methodError;
  if (!method) return 0;

  const { data: sale, error: saleError } = await supabase
    .from("daily_sales")
    .select("id")
    .eq("store_id", storeId)
    .eq("sale_date", date)
    .maybeSingle();
  if (saleError) throw saleError;
  if (!sale) return 0;

  const lines = await fetchAllPages(async (from, to) => await supabase
    .from("daily_sale_breakdowns")
    .select("gross_amount")
    .eq("daily_sale_id", sale.id)
    .eq("payment_method_id", method.id)
    .range(from, to));

  return sumAmounts(lines.map((line) => num(line.gross_amount)));
}

/** Only Cash expenses reduce the drawer; Card/Transfer must not. */
async function sumCashExpenses(storeId: string, date: string): Promise<number> {
  const supabase = createClient();
  const data = await fetchAllPages(async (from, to) => await supabase
    .from("expenses")
    .select("amount")
    .eq("store_id", storeId)
    .eq("expense_date", date)
    .eq("payment_method", "Cash")
    .is("deleted_at", null)
    .order("id", { ascending: true })
    .range(from, to));
  return sumAmounts(data.map((row) => num(row.amount)));
}

async function sumCashAdvances(storeId: string, date: string): Promise<number> {
  const supabase = createClient();
  const data = await fetchAllPages(async (from, to) => await supabase
    .from("employee_advances")
    .select("amount")
    .eq("store_id", storeId)
    .eq("advance_date", date)
    .eq("payment_method", "Cash")
    .is("deleted_at", null)
    .order("id", { ascending: true })
    .range(from, to));
  return sumAmounts(data.map((row) => num(row.amount)));
}

async function sumCashBills(storeId: string, date: string): Promise<number> {
  const supabase = createClient();
  const data = await fetchAllPages(async (from, to) => await supabase
    .from("bills")
    .select("total_amount")
    .eq("store_id", storeId)
    .eq("bill_date", date)
    .eq("payment_method", "Cash")
    .order("id", { ascending: true })
    .range(from, to));
  return sumAmounts(data.map((row) => num(row.total_amount)));
}

async function priorOpening(storeId: string, date: string): Promise<number> {
  const supabase = createClient();
  const { data: method, error: methodError } = await supabase
    .from("sales_payment_methods")
    .select("id")
    .eq("name", "Cash")
    .maybeSingle();
  if (methodError) throw methodError;

  const [sales, expenses, advances, bills, handovers] = await Promise.all([
    fetchAllPages(async (from, to) =>
      await supabase
        .from("daily_sales")
        .select("id, sale_date")
        .eq("store_id", storeId)
        .lt("sale_date", date)
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages(async (from, to) =>
      await supabase
        .from("expenses")
        .select("expense_date, amount")
        .eq("store_id", storeId)
        .eq("payment_method", "Cash")
        .is("deleted_at", null)
        .lt("expense_date", date)
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages(async (from, to) =>
      await supabase
        .from("employee_advances")
        .select("advance_date, amount")
        .eq("store_id", storeId)
        .eq("payment_method", "Cash")
        .is("deleted_at", null)
        .lt("advance_date", date)
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages(async (from, to) =>
      await supabase
        .from("bills")
        .select("bill_date, total_amount")
        .eq("store_id", storeId)
        .eq("payment_method", "Cash")
        .lt("bill_date", date)
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages(async (from, to) =>
      await supabase
        .from("cash_handovers")
        .select("handover_date, amount")
        .eq("store_id", storeId)
        .lt("handover_date", date)
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);

  const byDate = new Map<string, PriorDayCash>();
  function day(iso: string): PriorDayCash {
    const key = iso.slice(0, 10);
    const current = byDate.get(key);
    if (current) return current;
    const created: PriorDayCash = { date: key, sales: 0, expenses: 0, advances: 0, bills: 0, handed: 0 };
    byDate.set(key, created);
    return created;
  }

  const saleIds = sales.map((row) => String(row.id));
  const saleDate = new Map(sales.map((row) => [String(row.id), String(row.sale_date)]));
  if (method && saleIds.length > 0) {
    for (let index = 0; index < saleIds.length; index += 250) {
      const ids = saleIds.slice(index, index + 250);
      const lines = await fetchAllPages(async (from, to) =>
        await supabase
          .from("daily_sale_breakdowns")
          .select("daily_sale_id, gross_amount")
          .in("daily_sale_id", ids)
          .eq("payment_method_id", method.id)
          .order("daily_sale_id", { ascending: true })
          .range(from, to),
      );
      for (const line of lines) {
        const iso = saleDate.get(String(line.daily_sale_id));
        if (!iso) continue;
        const bucket = day(iso);
        bucket.sales = sumAmounts([bucket.sales, num(line.gross_amount)]);
      }
    }
  }

  for (const row of expenses) {
    const bucket = day(String(row.expense_date));
    bucket.expenses = sumAmounts([bucket.expenses, num(row.amount)]);
  }
  for (const row of advances) {
    const bucket = day(String(row.advance_date));
    bucket.advances = sumAmounts([bucket.advances, num(row.amount)]);
  }
  for (const row of bills) {
    const bucket = day(String(row.bill_date));
    bucket.bills = sumAmounts([bucket.bills, num(row.total_amount)]);
  }
  for (const row of handovers) {
    const bucket = day(String(row.handover_date));
    bucket.handed = sumAmounts([bucket.handed, num(row.amount)]);
  }

  return openingFromHistory([...byDate.values()], date);
}

export async function getCashRecon(storeId: string, date: string): Promise<CashRecon> {
  const [cashSales, cashExpenses, cashAdvances, cashBills, handovers, openingBalance] = await Promise.all([
    sumCashSales(storeId, date),
    sumCashExpenses(storeId, date),
    sumCashAdvances(storeId, date),
    sumCashBills(storeId, date),
    listHandovers({ storeId, date }),
    priorOpening(storeId, date),
  ]);

  const parts = {
    openingBalance,
    cashSales,
    cashExpenses,
    cashAdvances,
    cashBills,
  };
  const expected = expectedCash(parts);
  const handedOver = sumAmounts(handovers.map((row) => row.amount));

  return {
    storeId,
    date,
    ...parts,
    expected,
    handedOver,
    variance: variance(expected, handedOver),
    handovers,
  };
}

export async function createHandover(input: {
  storeId: string;
  handoverType: HandoverType;
  amount: number;
  notes?: string;
  slipKey?: string | null;
}): Promise<CashHandover> {
  if (
    !input.storeId?.trim() ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0 ||
    !["bank_deposit", "admin_handover"].includes(input.handoverType)
  ) {
    throw new Error("invalid_handover");
  }
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const handoverDate = await currentHandoverDate();

  const { data, error } = await supabase
    .from("cash_handovers")
    .insert({
      store_id: input.storeId,
      handover_date: handoverDate,
      handover_type: input.handoverType,
      amount: input.amount,
      notes: input.notes?.trim() || null,
      slip_key: input.slipKey ?? null,
      created_by: user?.id ?? null,
    })
    .select(handoverColumns)
    .single();

  if (error) throw error;
  return asHandover(data as Record<string, unknown>);
}

export async function updateHandoverSlip(id: string, slipKey: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("cash_handovers")
    .update({ slip_key: slipKey })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("handover_not_found");
}

export async function setVerified(id: string, verified: boolean): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("cash_handovers")
    .update({ verified_by_admin: verified })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("handover_not_found");
}
