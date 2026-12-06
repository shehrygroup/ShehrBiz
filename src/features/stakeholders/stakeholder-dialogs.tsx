"use client";

import { FormEvent, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { useLanguage } from "@/contexts/language-context";
import { saveStakeholder, softDeleteStakeholder } from "./api";
import type { ShopOption, Stakeholder, StakeholderInput } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

export function StakeholderFormDialog({
  stakeholder,
  shops,
  onClose,
  onSaved,
}: {
  stakeholder: Stakeholder | null;
  shops: ShopOption[];
  onClose: () => void;
  onSaved: (row: Stakeholder) => void;
}) {
  const { t, dir } = useLanguage();
  const [nameEn, setNameEn] = useState(stakeholder?.name_en ?? "");
  const [nameAr, setNameAr] = useState(stakeholder?.name_ar ?? "");
  const [role, setRole] = useState(stakeholder?.role ?? "");
  const [phone, setPhone] = useState(stakeholder?.contact_phone ?? "");
  const [email, setEmail] = useState(stakeholder?.contact_email ?? "");
  const [idDetails, setIdDetails] = useState(stakeholder?.id_details ?? "");
  const [storeIds, setStoreIds] = useState<string[]>(stakeholder?.associated_store_ids ?? []);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLFormElement>(onClose, saving);

  function toggleStore(id: string) {
    setStoreIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!nameEn.trim()) {
      setError(t.stakeholders.nameRequired);
      return;
    }
    const input: StakeholderInput = {
      name_en: nameEn,
      name_ar: nameAr,
      role,
      contact_phone: phone,
      contact_email: email,
      id_details: idDetails,
      associated_store_ids: storeIds,
    };
    setSaving(true);
    setError(null);
    try {
      const saved = await saveStakeholder(input, stakeholder?.id);
      onSaved(saved);
    } catch {
      setError(t.stakeholders.saveError);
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
        onSubmit={onSubmit}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-slate-900">
          {stakeholder ? t.stakeholders.edit : t.stakeholders.add}
        </h2>
        <div className="mt-4 space-y-3">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.stakeholders.nameEn}</span>
            <input required value={nameEn} onChange={(e) => setNameEn(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.stakeholders.nameAr}</span>
            <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.stakeholders.role}</span>
            <input value={role} onChange={(e) => setRole(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.stakeholders.phone}</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.stakeholders.email}</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.stakeholders.idDetails}</span>
            <textarea
              value={idDetails}
              onChange={(e) => setIdDetails(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 py-2 text-base outline-none ring-[var(--erp-primary)] focus:ring-2"
            />
          </label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">{t.stakeholders.stores}</legend>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-[var(--erp-border)] p-2">
              {shops.length === 0 ? (
                <p className="px-1 py-2 text-sm text-slate-500">{t.stakeholders.noShops}</p>
              ) : (
                shops.map((shop) => {
                  const label =
                    dir === "rtl" && shop.name_ar
                      ? shop.name_ar
                      : shop.store_code
                        ? `${shop.store_code} · ${shop.name_en}`
                        : shop.name_en;
                  return (
                    <label
                      key={shop.id}
                      className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-slate-800 hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={storeIds.includes(shop.id)}
                        onChange={() => toggleStore(shop.id)}
                        className="size-4 rounded border-slate-300 text-[var(--erp-primary)] focus:ring-[var(--erp-primary)]"
                      />
                      {label}
                    </label>
                  );
                })
              )}
            </div>
          </fieldset>
        </div>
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
            {t.stakeholders.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.stakeholders.save}
          </button>
        </div>
      </form>
    </div>
  );
}

export function StakeholderArchiveDialog({
  stakeholder,
  onClose,
  onArchived,
}: {
  stakeholder: Stakeholder;
  onClose: () => void;
  onArchived: (id: string) => void;
}) {
  const { t } = useLanguage();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archiveRef = useModalFocus<HTMLDivElement>(onClose, saving);

  async function onConfirm() {
    setSaving(true);
    setError(null);
    try {
      await softDeleteStakeholder(stakeholder.id);
      onArchived(stakeholder.id);
    } catch {
      setError(t.stakeholders.archiveError);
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
        <h2 className="text-lg font-semibold text-slate-900">{t.stakeholders.archiveTitle}</h2>
        <p className="mt-2 text-sm text-slate-600">{t.stakeholders.archiveBody}</p>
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
            {t.stakeholders.cancel}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={saving}
            className="min-h-11 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.stakeholders.archive}
          </button>
        </div>
      </div>
    </div>
  );
}
