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
import type {
  DocKind,
  DriverRef,
  ShopRef,
  Vehicle,
  VehicleInput,
  VehicleStatus,
} from "./types";

export type VehicleListFilters = ListPageParams & {
  q?: string;
};

export type VehicleExportFilters = Pick<VehicleListFilters, "q">;

const columns = `
  id, plate_en, plate_ar, model, chassis_no, photo_key, store_id, assigned_employee_id,
  istimara_key, istimara_expiry, insurance_key, insurance_expiry,
  fahas_key, fahas_expiry, operating_card_key, operating_card_expiry,
  status, created_at,
  store:stores!vehicles_store_id_fkey(id, store_code, name_en, name_ar),
  driver:employees!vehicles_assigned_employee_fk(id, employee_code, name_en, name_ar)
`;

function blank(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

function asShop(value: unknown): ShopRef | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const shop = row as ShopRef;
  if (!shop.id || !shop.name_en) return null;
  return shop;
}

function asDriver(value: unknown): DriverRef | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const driver = row as DriverRef;
  if (!driver.id || !driver.name_en) return null;
  return driver;
}

function asStatus(value: unknown): VehicleStatus {
  return String(value) === "inactive" ? "inactive" : "active";
}

function asVehicle(row: Record<string, unknown>): Vehicle {
  return {
    id: String(row.id),
    plate_en: row.plate_en ? String(row.plate_en) : null,
    plate_ar: row.plate_ar ? String(row.plate_ar) : null,
    model: row.model ? String(row.model) : null,
    chassis_no: row.chassis_no ? String(row.chassis_no) : null,
    photo_key: row.photo_key ? String(row.photo_key) : null,
    store_id: row.store_id ? String(row.store_id) : null,
    assigned_employee_id: row.assigned_employee_id ? String(row.assigned_employee_id) : null,
    istimara_key: row.istimara_key ? String(row.istimara_key) : null,
    istimara_expiry: row.istimara_expiry ? String(row.istimara_expiry) : null,
    insurance_key: row.insurance_key ? String(row.insurance_key) : null,
    insurance_expiry: row.insurance_expiry ? String(row.insurance_expiry) : null,
    fahas_key: row.fahas_key ? String(row.fahas_key) : null,
    fahas_expiry: row.fahas_expiry ? String(row.fahas_expiry) : null,
    operating_card_key: row.operating_card_key ? String(row.operating_card_key) : null,
    operating_card_expiry: row.operating_card_expiry ? String(row.operating_card_expiry) : null,
    status: asStatus(row.status),
    created_at: String(row.created_at ?? ""),
    store: asShop(row.store),
    driver: asDriver(row.driver),
  };
}

export async function listVehicles(
  filters: VehicleListFilters = {},
): Promise<ListPageResult<Vehicle>> {
  const supabase = createClient();
  const { page, pageSize, from, to } = normalizeListPage(filters);

  let query = supabase
    .from("vehicles")
    .select(columns)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(from, to);

  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        ["plate_en", "plate_ar", "model", "chassis_no"],
        needle,
      ),
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) =>
    asVehicle(row as Record<string, unknown>),
  );
  return sliceListPage(mapped, page, pageSize);
}

export async function listVehiclesForExport(
  filters: VehicleExportFilters = {},
): Promise<ListExportResult<Vehicle>> {
  const supabase = createClient();
  const cap = EXPORT_LIST_CAP;

  let query = supabase
    .from("vehicles")
    .select(columns)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range(0, cap);

  const needle = filters.q?.trim();
  if (needle) {
    query = query.or(
      orIlikeColumns(
        ["plate_en", "plate_ar", "model", "chassis_no"],
        needle,
      ),
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  const mapped = (data ?? []).map((row) =>
    asVehicle(row as Record<string, unknown>),
  );
  const truncated = mapped.length > cap;
  return {
    rows: truncated ? mapped.slice(0, cap) : mapped,
    truncated,
  };
}

export async function listShopOptions(): Promise<ShopRef[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("stores")
    .select("id, store_code, name_en, name_ar")
    .is("deleted_at", null)
    .order("store_code", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ShopRef[];
}

export async function listDriverOptions(): Promise<DriverRef[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, employee_code, name_en, name_ar")
    .is("deleted_at", null)
    .eq("approval_status", "approved")
    .eq("employment_status", "active")
    .order("name_en", { ascending: true });
  if (error) throw error;
  return (data ?? []) as DriverRef[];
}

export async function saveVehicle(input: VehicleInput, id?: string): Promise<Vehicle> {
  if (!input.plate_en?.trim() && !input.plate_ar?.trim()) {
    throw new Error("vehicle_plate_required");
  }
  const supabase = createClient();
  const payload = {
    plate_en: blank(input.plate_en),
    plate_ar: blank(input.plate_ar),
    model: blank(input.model),
    chassis_no: blank(input.chassis_no),
    store_id: blank(input.store_id),
    assigned_employee_id: blank(input.assigned_employee_id),
    status: input.status,
    istimara_expiry: blank(input.istimara_expiry),
    insurance_expiry: blank(input.insurance_expiry),
    fahas_expiry: blank(input.fahas_expiry),
    operating_card_expiry: blank(input.operating_card_expiry),
  };

  if (id) {
    const { data, error } = await supabase
      .from("vehicles")
      .update(payload)
      .eq("id", id)
      .select(columns)
      .single();
    if (error) throw error;
    return asVehicle(data as Record<string, unknown>);
  }

  const { data, error } = await supabase
    .from("vehicles")
    .insert(payload)
    .select(columns)
    .single();
  if (error) throw error;
  return asVehicle(data as Record<string, unknown>);
}

export async function softDeleteVehicle(id: string): Promise<void> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .is("deleted_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("vehicle_not_found");
}

export async function updateVehiclePhoto(id: string, photoKey: string): Promise<Vehicle> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update({ photo_key: photoKey })
    .eq("id", id)
    .select(columns)
    .single();
  if (error) throw error;
  return asVehicle(data as Record<string, unknown>);
}

const DOC_KEY: Record<DocKind, string> = {
  istimara: "istimara_key",
  insurance: "insurance_key",
  fahas: "fahas_key",
  operating_card: "operating_card_key",
};

export async function updateVehicleAssets(
  id: string,
  input: {
    photo_key?: string;
    istimara_key?: string;
    insurance_key?: string;
    fahas_key?: string;
    operating_card_key?: string;
  },
): Promise<Vehicle> {
  if (Object.keys(input).length === 0) throw new Error("vehicle_assets_required");
  const supabase = createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update(input)
    .eq("id", id)
    .select(columns)
    .single();
  if (error) throw error;
  return asVehicle(data as Record<string, unknown>);
}

export async function updateVehicleDocKey(
  id: string,
  kind: DocKind,
  objectKey: string,
): Promise<Vehicle> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .update({ [DOC_KEY[kind]]: objectKey })
    .eq("id", id)
    .select(columns)
    .single();
  if (error) throw error;
  return asVehicle(data as Record<string, unknown>);
}
