import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { R2ObjectPrefix } from "@/lib/r2/types";

const KNOWN_PREFIXES: readonly R2ObjectPrefix[] = [
  "employees",
  "stores",
  "vehicles",
  "receipts",
  "bills",
  "cash-handovers",
  "templates",
  "misc",
] as const;

const STORE_DENIED_PREFIXES = new Set<R2ObjectPrefix>([
  "templates",
  "vehicles",
  "stores",
  "misc",
]);

export type R2CallerProfile = {
  id: string;
  role: string;
  is_active: boolean;
  assigned_store_id: string | null;
  deleted_at: string | null;
};

export type R2AuthAction = "upload" | "view" | "delete";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

/** Reject traversal / absolute / backslash keys; return prefix + entityId. */
export function parseObjectKey(objectKey: string): {
  prefix: R2ObjectPrefix;
  entityId: string;
} | null {
  const key = objectKey.trim();
  if (!key || key.includes("..") || key.startsWith("/") || key.includes("\\")) {
    return null;
  }
  const parts = key.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const prefix = parts[0] as R2ObjectPrefix;
  if (!KNOWN_PREFIXES.includes(prefix)) return null;
  const entityId = parts[1];
  if (!entityId || entityId.includes("..")) return null;
  return { prefix, entityId };
}

export async function loadR2Caller(
  supabase: SupabaseClient,
  userId: string,
): Promise<R2CallerProfile | null> {
  const { data, error } = await supabase
    .from("user_profiles")
    .select("id, role, is_active, assigned_store_id, deleted_at")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    id: String(data.id),
    role: String(data.role),
    is_active: Boolean(data.is_active),
    assigned_store_id: data.assigned_store_id
      ? String(data.assigned_store_id)
      : null,
    deleted_at: data.deleted_at ? String(data.deleted_at) : null,
  };
}

async function employeeInStore(
  supabase: SupabaseClient,
  employeeId: string,
  storeId: string,
): Promise<{
  ok: boolean;
  saudi_id_key: string | null;
  baladiya_key: string | null;
  photo_key: string | null;
}> {
  if (!isUuid(employeeId)) {
    return { ok: false, saudi_id_key: null, baladiya_key: null, photo_key: null };
  }
  const { data } = await supabase
    .from("employees")
    .select("id, store_id, saudi_id_key, baladiya_key, photo_key, deleted_at")
    .eq("id", employeeId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data || String(data.store_id) !== storeId) {
    return { ok: false, saudi_id_key: null, baladiya_key: null, photo_key: null };
  }
  return {
    ok: true,
    saudi_id_key: data.saudi_id_key ? String(data.saudi_id_key) : null,
    baladiya_key: data.baladiya_key ? String(data.baladiya_key) : null,
    photo_key: data.photo_key ? String(data.photo_key) : null,
  };
}

async function rowOwnedByStore(
  supabase: SupabaseClient,
  table: "cash_handovers" | "expenses" | "bills",
  id: string,
  storeId: string,
): Promise<boolean> {
  if (!isUuid(id)) return false;
  const { data } = await supabase
    .from(table)
    .select("id, store_id")
    .eq("id", id)
    .maybeSingle();
  return Boolean(data && String(data.store_id) === storeId);
}

/**
 * Authorize R2 upload/view/delete for the caller.
 * Card-replace deletes: objectKey must still equal current saudi_id_key or baladiya_key
 * (upload-client deletes previousKey before the DB column is overwritten).
 */
export async function authorizeR2ObjectKey(
  supabase: SupabaseClient,
  profile: R2CallerProfile,
  objectKey: string,
  action: R2AuthAction,
): Promise<{ ok: true } | { ok: false; status: 400 | 403; error: string }> {
  if (!profile.is_active || profile.deleted_at) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  const parsed = parseObjectKey(objectKey);
  if (!parsed) {
    return { ok: false, status: 400, error: "Invalid object key" };
  }

  if (profile.role === "admin") {
    return { ok: true };
  }

  if (profile.role !== "store_user" || !profile.assigned_store_id) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  const storeId = profile.assigned_store_id;
  if (STORE_DENIED_PREFIXES.has(parsed.prefix)) {
    return { ok: false, status: 403, error: "Forbidden" };
  }

  if (parsed.prefix === "employees") {
    const emp = await employeeInStore(supabase, parsed.entityId, storeId);
    if (!emp.ok) {
      return { ok: false, status: 403, error: "Forbidden" };
    }
    if (
      action === "upload" &&
      (objectKey === emp.photo_key ||
        objectKey === emp.saudi_id_key ||
        objectKey === emp.baladiya_key)
    ) {
      return { ok: false, status: 403, error: "Object already exists" };
    }
    if (action === "delete") {
      const allowed =
        objectKey === emp.saudi_id_key ||
        objectKey === emp.baladiya_key ||
        objectKey === emp.photo_key;
      if (!allowed) {
        return { ok: false, status: 403, error: "Forbidden" };
      }
    }
    return { ok: true };
  }

  if (parsed.prefix === "cash-handovers") {
    const owned = await rowOwnedByStore(
      supabase,
      "cash_handovers",
      parsed.entityId,
      storeId,
    );
    if (!owned) return { ok: false, status: 403, error: "Forbidden" };
    if (action === "delete") {
      return { ok: false, status: 403, error: "Forbidden" };
    }
    return { ok: true };
  }

  if (parsed.prefix === "receipts") {
    const owned = await rowOwnedByStore(
      supabase,
      "expenses",
      parsed.entityId,
      storeId,
    );
    if (!owned) return { ok: false, status: 403, error: "Forbidden" };
    if (action === "delete") {
      return { ok: false, status: 403, error: "Forbidden" };
    }
    return { ok: true };
  }

  if (parsed.prefix === "bills") {
    const owned = await rowOwnedByStore(
      supabase,
      "bills",
      parsed.entityId,
      storeId,
    );
    if (!owned) return { ok: false, status: 403, error: "Forbidden" };
    if (action === "delete") {
      return { ok: false, status: 403, error: "Forbidden" };
    }
    return { ok: true };
  }

  return { ok: false, status: 403, error: "Forbidden" };
}
