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
import type { Shop, ShopInput } from "./types";

const columns =
  "id, store_code, name_en, name_ar, category, photo_key, google_map_url, cr_expiry, license_expiry, rent_expiry, created_at";

export type ShopListFilters = ListPageParams & {
  q?: string;
};

export type ShopExportFilters = Pick<ShopListFilters, "q">;

export async function listShops(
  filters: ShopListFilters = {},
): Promise<ListPageResult<Shop>> {
  const supabase = createClient();
  const { page, pageSize, from, to } = normalizeListPage(filters);

  let query = supabase
    .from("stores")
    .select(columns)
    .is("deleted_at", null)
    .order("store_code", { ascending: true })
    .range(from, to);

  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(["name_en", "name_ar", "store_code", "category"], needle),
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  return sliceListPage((data ?? []) as Shop[], page, pageSize);
}

export async function listShopsForExport(
  filters: ShopExportFilters = {},
): Promise<ListExportResult<Shop>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;

  let query = supabase
    .from("stores")
    .select(columns)
    .is("deleted_at", null)
    .order("store_code", { ascending: true })
    .range(0, cap);

  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(["name_en", "name_ar", "store_code", "category"], needle),
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []) as Shop[];
  const truncated = rows.length > cap;
  return { rows: truncated ? rows.slice(0, cap) : rows, truncated };
}

export async function getShop(id: string): Promise<Shop | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stores")
    .select(columns)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw error;
  return (data as Shop | null) ?? null;
}

export async function saveShop(input: ShopInput, id?: string): Promise<Shop> {
  if (!input.name_en?.trim()) throw new Error("shop_name_required");
  const supabase = createClient();
  const payload = {
    name_en: input.name_en.trim(),
    name_ar: input.name_ar.trim() || null,
    category: input.category.trim() || null,
    google_map_url: input.google_map_url.trim() || null,
    cr_expiry: input.cr_expiry.trim() || null,
    license_expiry: input.license_expiry.trim() || null,
    rent_expiry: input.rent_expiry.trim() || null,
  };

  const query = id
    ? supabase.from("stores").update(payload).eq("id", id)
    : supabase.from("stores").insert(payload);

  const { data, error } = await query.select(columns).single();
  if (error) throw error;
  return data as Shop;
}

export async function archiveShop(id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stores")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new Error("shop_not_found");
}

export async function updateShopPhoto(
  id: string,
  photoKey: string,
): Promise<Shop> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stores")
    .update({ photo_key: photoKey })
    .eq("id", id)
    .select(columns)
    .single();
  if (error) throw error;
  return data as Shop;
}

export function safeMapUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString();
  } catch {
    return null;
  }
  return null;
}

export function invalidMapUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return safeMapUrl(trimmed) === null;
}
