import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllPages } from "@/lib/supabase/fetch-all";
import type { AppRole } from "@/lib/auth/roles";
import type { AppUser, SettingsShopRef } from "@/features/settings-system/types";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role, is_active, deleted_at")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin" || !profile.is_active || profile.deleted_at) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { user, supabase };
}

function asShop(value: unknown): SettingsShopRef | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const shop = row as SettingsShopRef;
  if (!shop.id || !shop.name_en) return null;
  return shop;
}

function asRole(value: unknown): AppRole {
  return value === "admin" ? "admin" : "store_user";
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();

  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string" &&
    error.message.trim()
  ) {
    return error.message.trim();
  }

  return fallback;
}

function logApiError(operation: string, error: unknown, message: string): void {
  const code =
    error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : undefined;
  console.error(`[admin/users] ${operation} failed`, { code, message });
}

export async function GET() {
  try {
    const gate = await requireAdmin();
    if ("error" in gate && gate.error) return gate.error;

    const profiles = await fetchAllPages(async (from, to) =>
      await gate.supabase
        .from("user_profiles")
        .select(
          `id, role, assigned_store_id, is_active, preferred_lang, full_name, deleted_at,
           store:stores!user_profiles_assigned_store_id_fkey(id, store_code, name_en, name_ar)`,
        )
        .is("deleted_at", null)
        .order("full_name", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    );

    const admin = createAdminClient();
    const authUsers: { id: string; email?: string }[] = [];
    for (let page = 1; ; page += 1) {
      const { data, error: authError } = await admin.auth.admin.listUsers({
        perPage: 1000,
        page,
      });
      if (authError) throw authError;
      const rows = data.users ?? [];
      authUsers.push(...rows);
      if (rows.length < 1000) break;
    }

    const emailById = new Map(authUsers.map((u) => [u.id, u.email ?? ""]));

    const users: AppUser[] = profiles.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: String(r.id),
        email: emailById.get(String(r.id)) ?? "",
        full_name: r.full_name ? String(r.full_name) : null,
        role: asRole(r.role),
        assigned_store_id: r.assigned_store_id ? String(r.assigned_store_id) : null,
        is_active: Boolean(r.is_active),
        preferred_lang: r.preferred_lang === "ar" ? "ar" : "en",
        deleted_at: r.deleted_at ? String(r.deleted_at) : null,
        store: asShop(r.store),
      };
    });

    return NextResponse.json({ users });
  } catch (error) {
    const message = getErrorMessage(error, "Failed to list users");
    logApiError("GET", error, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const gate = await requireAdmin();
    if ("error" in gate && gate.error) return gate.error;

    const body = (await request.json()) as {
      email?: string;
      password?: string;
      full_name?: string;
      role?: string;
      assigned_store_id?: string | null;
      preferred_lang?: string;
      is_active?: boolean;
    };

    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const fullName = (body.full_name ?? "").trim();
    const role: AppRole = body.role === "admin" ? "admin" : "store_user";
    const preferredLang = body.preferred_lang === "ar" ? "ar" : "en";
    const isActive = body.is_active !== false;
    const storeId =
      role === "store_user" && body.assigned_store_id
        ? String(body.assigned_store_id)
        : null;

    if (!email || !password || password.length < 8 || !fullName) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    if (role === "store_user" && !storeId) {
      return NextResponse.json({ error: "Store required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createError || !created.user) {
      return NextResponse.json(
        { error: createError?.message ?? "Could not create auth user" },
        { status: 400 },
      );
    }

    const { data: profile, error: profileError } = await gate.supabase
      .from("user_profiles")
      .upsert({
        id: created.user.id,
        role,
        assigned_store_id: storeId,
        is_active: isActive,
        preferred_lang: preferredLang,
        full_name: fullName,
        deleted_at: null,
      })
      .select(
        `id, role, assigned_store_id, is_active, preferred_lang, full_name, deleted_at,
         store:stores!user_profiles_assigned_store_id_fkey(id, store_code, name_en, name_ar)`,
      )
      .single();

    if (profileError) {
      await admin.auth.admin.deleteUser(created.user.id);
      throw profileError;
    }

    const r = profile as Record<string, unknown>;
    const user: AppUser = {
      id: String(r.id),
      email,
      full_name: fullName,
      role: asRole(r.role),
      assigned_store_id: r.assigned_store_id ? String(r.assigned_store_id) : null,
      is_active: Boolean(r.is_active),
      preferred_lang: r.preferred_lang === "ar" ? "ar" : "en",
      deleted_at: null,
      store: asShop(r.store),
    };

    return NextResponse.json({ user });
  } catch (error) {
    const message = getErrorMessage(error, "Failed to create user");
    logApiError("POST", error, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const gate = await requireAdmin();
    if ("error" in gate && gate.error) return gate.error;

    const body = (await request.json()) as {
      id?: string;
      full_name?: string;
      role?: string;
      assigned_store_id?: string | null;
      preferred_lang?: string;
      is_active?: boolean;
      password?: string;
      archive?: boolean;
    };

    const id = body.id?.trim();
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    if (body.archive) {
      const { data, error } = await gate.supabase
        .from("user_profiles")
        .update({ deleted_at: new Date().toISOString(), is_active: false })
        .eq("id", id)
        .is("deleted_at", null)
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      return NextResponse.json({ ok: true });
    }

    const admin = createAdminClient();
    const role: AppRole = body.role === "admin" ? "admin" : "store_user";
    const storeId =
      role === "store_user" && body.assigned_store_id
        ? String(body.assigned_store_id)
        : null;
    const fullName = (body.full_name ?? "").trim();
    if (!fullName) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    if (role === "store_user" && !storeId) {
      return NextResponse.json({ error: "Store required" }, { status: 400 });
    }
    if (body.password !== undefined && body.password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters" }, { status: 400 });
    }

    const { data: authUserData, error: authUserError } = await admin.auth.admin.getUserById(id);
    if (authUserError) throw authUserError;

    const { data: previousProfile, error: previousProfileError } =
      await gate.supabase
        .from("user_profiles")
        .select(
          "id, role, assigned_store_id, is_active, preferred_lang, full_name, deleted_at",
        )
        .eq("id", id)
        .is("deleted_at", null)
        .maybeSingle();
    if (previousProfileError) throw previousProfileError;
    if (!previousProfile) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const { data: profile, error: profileError } = await gate.supabase
      .from("user_profiles")
      .update({
        full_name: fullName,
        role,
        assigned_store_id: storeId,
        preferred_lang: body.preferred_lang === "ar" ? "ar" : "en",
        is_active: body.is_active !== false,
      })
      .eq("id", id)
      .is("deleted_at", null)
      .select(
        `id, role, assigned_store_id, is_active, preferred_lang, full_name, deleted_at,
         store:stores!user_profiles_assigned_store_id_fkey(id, store_code, name_en, name_ar)`,
      )
      .single();

    if (profileError) throw profileError;

    if (body.password) {
      const { error: pwError } = await admin.auth.admin.updateUserById(id, {
        password: body.password,
      });
      if (pwError) {
        const { error: rollbackError } = await gate.supabase
          .from("user_profiles")
          .update({
            full_name: previousProfile.full_name,
            role: previousProfile.role,
            assigned_store_id: previousProfile.assigned_store_id,
            preferred_lang: previousProfile.preferred_lang,
            is_active: previousProfile.is_active,
          })
          .eq("id", id)
          .is("deleted_at", null);
        if (rollbackError) {
          throw new Error(
            `Password update and profile rollback failed: ${pwError.message}; ${rollbackError.message}`,
          );
        }
        return NextResponse.json(
          {
            error: pwError.message,
            profileUpdated: true,
            passwordUpdated: false,
          },
          { status: 400 },
        );
      }
    }

    const r = profile as Record<string, unknown>;
    const user: AppUser = {
      id: String(r.id),
      email: authUserData.user?.email ?? "",
      full_name: r.full_name ? String(r.full_name) : null,
      role: asRole(r.role),
      assigned_store_id: r.assigned_store_id ? String(r.assigned_store_id) : null,
      is_active: Boolean(r.is_active),
      preferred_lang: r.preferred_lang === "ar" ? "ar" : "en",
      deleted_at: r.deleted_at ? String(r.deleted_at) : null,
      store: asShop(r.store),
    };

    return NextResponse.json({ user });
  } catch (error) {
    const message = getErrorMessage(error, "Failed to update user");
    logApiError("PATCH", error, message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
