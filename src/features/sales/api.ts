import {
  EXPORT_LIST_CAP,
  type ListExportResult,
} from "@/lib/list-page";
import { fetchBusinessDate } from "@/lib/riyadh-date";
import { createClient } from "@/lib/supabase/client";
import { lineMath, sortMethods } from "./calc";
import type { DailySale, PaymentMethod, SaleLine, ShopRef } from "./types";

const saleColumns = `
  id, store_id, sale_date, total_gross, total_commission, total_commission_vat, total_net, is_locked,
  store:stores!daily_sales_store_id_fkey(id, store_code, name_en, name_ar),
  lines:daily_sale_breakdowns(payment_method_id, gross_amount, commission_amount, commission_vat, net_amount)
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

function asSale(row: Record<string, unknown>): DailySale {
  const lines = Array.isArray(row.lines) ? row.lines : [];
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    sale_date: String(row.sale_date),
    total_gross: num(row.total_gross),
    total_commission: num(row.total_commission),
    total_commission_vat: num(row.total_commission_vat),
    total_net: num(row.total_net),
    is_locked: Boolean(row.is_locked),
    store: asShop(row.store),
    lines: lines.map((line) => {
      const item = line as Record<string, unknown>;
      return {
        payment_method_id: String(item.payment_method_id),
        gross_amount: num(item.gross_amount),
        commission_amount: num(item.commission_amount),
        commission_vat: num(item.commission_vat),
        net_amount: num(item.net_amount),
      } satisfies SaleLine;
    }),
  };
}

/** Business date in Asia/Riyadh (YYYY-MM-DD); prefers DB current_sale_date(). */
export async function currentSaleDate(): Promise<string> {
  const supabase = createClient();
  return fetchBusinessDate(supabase);
}

export async function listPaymentMethods(): Promise<PaymentMethod[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("sales_payment_methods")
    .select("id, name, commission_rate, apply_commission_vat")
    .eq("is_active", true);

  if (error) throw error;
  return sortMethods(
    (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      commission_rate: num(row.commission_rate),
      apply_commission_vat: Boolean(row.apply_commission_vat),
    })),
  );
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
    .select("assigned_store_id")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (!data?.assigned_store_id) return null;

  const { data: shop, error: shopError } = await supabase
    .from("stores")
    .select("id, store_code, name_en, name_ar")
    .eq("id", data.assigned_store_id)
    .is("deleted_at", null)
    .maybeSingle();

  if (shopError) throw shopError;
  return (shop as ShopRef | null) ?? null;
}

export async function listSales(): Promise<DailySale[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("daily_sales")
    .select(saleColumns)
    .order("sale_date", { ascending: false });

  if (error) throw error;
  return (data ?? []).map((row) => asSale(row as Record<string, unknown>));
}

export async function listSalesForExport(): Promise<ListExportResult<DailySale>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;
  const { data, error } = await supabase
    .from("daily_sales")
    .select(saleColumns)
    .order("sale_date", { ascending: false })
    .range(0, cap); // inclusive end → cap+1 rows to detect truncation
  if (error) throw error;
  const mapped = (data ?? []).map((row) => asSale(row as Record<string, unknown>));
  const truncated = mapped.length > cap;
  return { rows: truncated ? mapped.slice(0, cap) : mapped, truncated };
}

export async function getSaleById(id: string): Promise<DailySale | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("daily_sales")
    .select(saleColumns)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data ? asSale(data as Record<string, unknown>) : null;
}

export async function getSale(storeId: string, saleDate: string): Promise<DailySale | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("daily_sales")
    .select(saleColumns)
    .eq("store_id", storeId)
    .eq("sale_date", saleDate)
    .maybeSingle();

  if (error) throw error;
  return data ? asSale(data as Record<string, unknown>) : null;
}

function amountsToLines(amounts: Record<string, number>, methods: PaymentMethod[]) {
  return methods.map((method) => {
    const math = lineMath(amounts[method.id] ?? 0, method.commission_rate, method.apply_commission_vat);
    return {
      payment_method_id: method.id,
      gross_amount: math.gross,
      commission_amount: math.commission,
      commission_vat: math.vat,
      net_amount: math.net,
    };
  });
}

export async function saveDay(input: {
  storeId: string;
  amounts: Record<string, number>;
  methods: PaymentMethod[];
  lock: boolean;
  existingId?: string;
}): Promise<{ sale: DailySale; alreadyRecorded: boolean }> {
  const amounts = input.methods.map((method) => input.amounts[method.id] ?? 0);
  if (
    amounts.some((amount) => !Number.isFinite(amount) || amount < 0) ||
    !amounts.some((amount) => amount > 0)
  ) {
    throw new Error("invalid_sale_amounts");
  }

  const supabase = createClient();
  const lines = amountsToLines(input.amounts, input.methods);
  const { data: saleId, error } = await supabase.rpc("save_daily_sales_day", {
    p_store_id: input.storeId,
    p_sale_id: input.existingId ?? null,
    p_breakdowns: lines,
    p_lock: input.lock,
  });

  if (error) {
    if (!input.existingId && error.message.includes("daily_sale_already_recorded")) {
      const existing = await getSale(input.storeId, await currentSaleDate());
      if (existing) return { sale: existing, alreadyRecorded: true };
    }
    throw error;
  }
  if (!saleId) throw new Error("missing sale");

  const saved = await getSaleById(saleId);
  if (!saved) throw new Error("missing sale");
  return { sale: saved, alreadyRecorded: false };
}
