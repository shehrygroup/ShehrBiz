"use client";

import { FormEvent, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { useLanguage } from "@/contexts/language-context";
import type { AppRole } from "@/lib/auth/roles";
import { archiveUser, createUser, updateUser } from "./api";
import { getUserErrorMessage } from "./user-error-message";
import type { AppUser, SettingsShopRef } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

function shopLabel(shop: SettingsShopRef): string {
  return shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en;
}

export function UserFormDialog({
  user,
  shops,
  shopLoadFailed,
  onClose,
  onSaved,
}: {
  user: AppUser | null;
  shops: SettingsShopRef[];
  shopLoadFailed: boolean;
  onClose: () => void;
  onSaved: (user: AppUser) => void;
}) {
  const { t } = useLanguage();
  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AppRole>(user?.role ?? "store_user");
  const [storeId, setStoreId] = useState(user?.assigned_store_id ?? shops[0]?.id ?? "");
  const [lang, setLang] = useState<"en" | "ar">(user?.preferred_lang ?? "en");
  const [active, setActive] = useState(user?.is_active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLFormElement>(onClose, saving);

  const orphanStoreId =
    user?.assigned_store_id && !shops.some((shop) => shop.id === user.assigned_store_id)
      ? user.assigned_store_id
      : null;
  const orphanLabel = user?.store
    ? shopLabel(user.store)
    : orphanStoreId
      ? "—"
      : null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!fullName.trim()) {
      setError(t.settings.nameRequired);
      return;
    }
    if (!user && (!email.trim() || password.length < 8)) {
      setError(t.settings.credentialsRequired);
      return;
    }
    if (user && password && password.length < 8) {
      setError(t.settings.credentialsRequired);
      return;
    }
    if (role === "store_user" && shops.length === 0 && !orphanStoreId) {
      setError(t.settings.noShops);
      return;
    }
    if (role === "store_user" && !storeId) {
      setError(t.settings.shopRequired);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved = user
        ? await updateUser({
            id: user.id,
            full_name: fullName.trim(),
            role,
            assigned_store_id: role === "store_user" ? storeId : null,
            preferred_lang: lang,
            is_active: active,
            password: password || undefined,
          })
        : await createUser({
            email: email.trim(),
            password,
            full_name: fullName.trim(),
            role,
            assigned_store_id: role === "store_user" ? storeId : null,
            preferred_lang: lang,
            is_active: active,
          });
      onSaved(saved);
    } catch (caught) {
      const message = getUserErrorMessage(caught) ?? "";
      setError(
        message.startsWith("profile_updated:")
          ? t.settings.profileUpdatedPasswordFailed.replace(
              "{error}",
              message.slice("profile_updated:".length),
            )
          : message || (user ? t.settings.saveError : t.settings.createError),
      );
      setSaving(false);
    }
  }

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onClick={onClose}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => void onSubmit(event)}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">
          {user ? t.settings.editUser : t.settings.addUser}
        </h2>
        {shopLoadFailed ? (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {t.settings.shopLoadError}
          </p>
        ) : null}
        <div className="mt-4 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.settings.fullName}</span>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={fieldClass} />
          </label>
          {!user && (
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.settings.email}</span>
              <input
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={fieldClass}
              />
            </label>
          )}
          {user && (
            <p className="text-sm text-slate-600">
              {t.settings.email}: <span className="font-medium text-slate-900">{user.email || "—"}</span>
            </p>
          )}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">
              {user ? t.settings.newPassword : t.settings.password}
            </span>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={user ? t.settings.passwordOptional : undefined}
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.settings.role}</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AppRole)}
              className={fieldClass}
            >
              <option value="store_user">{t.settings.roleStore}</option>
              <option value="admin">{t.settings.roleAdmin}</option>
            </select>
          </label>
          {role === "store_user" && (
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.settings.shop}</span>
              <select
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className={fieldClass}
                disabled={shops.length === 0 && !orphanStoreId}
              >
                {shops.length === 0 && !orphanStoreId ? (
                  <option value="">{t.settings.noShops}</option>
                ) : (
                  <>
                    <option value="">—</option>
                    {orphanStoreId && orphanLabel ? (
                      <option value={orphanStoreId}>{orphanLabel}</option>
                    ) : null}
                    {shops.map((shop) => (
                      <option key={shop.id} value={shop.id}>
                        {shopLabel(shop)}
                      </option>
                    ))}
                  </>
                )}
              </select>
              {shops.length === 0 && !orphanStoreId ? (
                <span className="text-xs text-amber-800">{t.settings.noShops}</span>
              ) : null}
            </label>
          )}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.settings.language}</span>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as "en" | "ar")}
              className={fieldClass}
            >
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="size-5 rounded border-[var(--erp-border)]"
            />
            {t.settings.active}
          </label>
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
            >
              {t.settings.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? t.common.loading : t.settings.save}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function UserArchiveDialog({
  user,
  onClose,
  onArchived,
}: {
  user: AppUser;
  onClose: () => void;
  onArchived: (id: string) => void;
}) {
  const { t } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archiveRef = useModalFocus<HTMLDivElement>(onClose, saving);

  async function onArchive() {
    setSaving(true);
    setError(null);
    try {
      await archiveUser(user.id);
      onArchived(user.id);
    } catch {
      setError(t.settings.archiveError);
      setSaving(false);
    }
  }

  return (
    <div
      role="presentation"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
      onClick={onClose}
    >
      <div
        ref={archiveRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">{t.settings.archiveTitle}</h2>
        <p className="mt-2 text-sm text-slate-600">{t.settings.archiveBody}</p>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.settings.cancel}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onArchive()}
            className="min-h-11 rounded-xl bg-amber-700 px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.settings.archive}
          </button>
        </div>
      </div>
    </div>
  );
}
