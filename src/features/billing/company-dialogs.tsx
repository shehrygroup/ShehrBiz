"use client";

import { FormEvent, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { useLanguage } from "@/contexts/language-context";
import { saveTaxCompany, softDeleteTaxCompany } from "./api";
import type { TaxCompany, TaxCompanyInput } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

export function CompanyFormDialog({
  company,
  onClose,
  onSaved,
}: {
  company: TaxCompany | null;
  onClose: () => void;
  onSaved: (company: TaxCompany) => void;
}) {
  const { t } = useLanguage();
  const [nameEn, setNameEn] = useState(company?.name_en ?? "");
  const [nameAr, setNameAr] = useState(company?.name_ar ?? "");
  const [taxId, setTaxId] = useState(company?.tax_id ?? "");
  const [cr, setCr] = useState(company?.cr_number ?? "");
  const [address, setAddress] = useState(company?.address ?? "");
  const [phone, setPhone] = useState(company?.phone ?? "");
  const [phoneAlt, setPhoneAlt] = useState(company?.phone_alt ?? "");
  const [email, setEmail] = useState(company?.email ?? "");
  const [salesperson, setSalesperson] = useState(company?.salesperson_phone ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLFormElement>(onClose, saving);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!nameEn.trim()) {
      setError(t.billing.nameRequired);
      return;
    }
    const input: TaxCompanyInput = {
      name_en: nameEn,
      name_ar: nameAr,
      tax_id: taxId,
      cr_number: cr,
      address,
      phone,
      phone_alt: phoneAlt,
      email,
      salesperson_phone: salesperson,
    };
    setSaving(true);
    setError(null);
    try {
      const saved = await saveTaxCompany(input, company?.id);
      onSaved(saved);
    } catch {
      setError(t.billing.companySaveError);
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
          {company ? t.billing.editCompany : t.billing.addCompany}
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-slate-700">{t.billing.nameEn}</span>
            <input required value={nameEn} onChange={(e) => setNameEn(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-slate-700">{t.billing.nameAr}</span>
            <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.billing.taxId}</span>
            <input value={taxId} onChange={(e) => setTaxId(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.billing.crNumber}</span>
            <input value={cr} onChange={(e) => setCr(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-slate-700">{t.billing.address}</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.billing.phone}</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.billing.phoneAlt}</span>
            <input value={phoneAlt} onChange={(e) => setPhoneAlt(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.billing.email}</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.billing.salesperson}</span>
            <input value={salesperson} onChange={(e) => setSalesperson(e.target.value)} className={fieldClass} />
          </label>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700">
            {t.billing.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.billing.save}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CompanyArchiveDialog({
  company,
  onClose,
  onArchived,
}: {
  company: TaxCompany;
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
      await softDeleteTaxCompany(company.id);
      onArchived(company.id);
    } catch {
      setError(t.billing.archiveError);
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
        <h2 className="text-lg font-semibold text-slate-900">{t.billing.archiveTitle}</h2>
        <p className="mt-2 text-sm text-slate-600">{t.billing.archiveBody}</p>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700">
            {t.billing.cancel}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={saving}
            className="min-h-11 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.billing.archive}
          </button>
        </div>
      </div>
    </div>
  );
}
