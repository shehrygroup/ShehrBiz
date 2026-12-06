"use client";

import { FormEvent, useEffect, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { PhotoField } from "@/components/media/photo-field";
import { useLanguage } from "@/contexts/language-context";
import { deleteR2Object, uploadEntityImage } from "@/lib/r2/upload-client";
import {
  archiveEmployee,
  invalidIban,
  listJobRoleOptions,
  listShopOptions,
  saveEmployee,
  updateEmployeePhoto,
} from "./api";
import {
  digitsOnly,
  formatPhoneE164,
  parseStoredPhone,
  validateIqama,
  validateMobileNational,
} from "./field-validation";
import { JOB_ADD_VALUE, mergeJobRoles } from "./job-roles";
import { DEFAULT_PHONE_DIAL, PHONE_CODES } from "./phone-codes";
import { SAUDI_BANKS, bankByCode, bankNameForCode, bankOptionLabel } from "./saudi-banks";
import type { Employee, EmployeeInput, EmploymentStatus, ShopOption } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

function shopLabel(shop: ShopOption): string {
  return shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en;
}

export function EmployeeFormDialog({
  employee,
  onClose,
  onSaved,
}: {
  employee: Employee | null;
  onClose: () => void;
  onSaved: (employee: Employee) => void;
}) {
  const { t, dir } = useLanguage();
  const parsedPhone = parseStoredPhone(employee?.phone);
  const [shops, setShops] = useState<ShopOption[]>([]);
  const [shopsReady, setShopsReady] = useState(false);
  const [jobRoles, setJobRoles] = useState<string[]>(() =>
    mergeJobRoles([employee?.job_position]),
  );
  const [nameEn, setNameEn] = useState(employee?.name_en ?? "");
  const [nameAr, setNameAr] = useState(employee?.name_ar ?? "");
  const [email, setEmail] = useState(employee?.email ?? "");
  const [joining, setJoining] = useState(employee?.date_of_joining ?? "");
  const [iqama, setIqama] = useState(() => digitsOnly(employee?.iqama_number ?? "").slice(0, 10));
  const [phoneDial, setPhoneDial] = useState(parsedPhone.dial || DEFAULT_PHONE_DIAL);
  const [phoneNational, setPhoneNational] = useState(parsedPhone.national);
  const [address, setAddress] = useState(employee?.address ?? "");
  const [job, setJob] = useState(employee?.job_position ?? "");
  const [storeId, setStoreId] = useState(employee?.store_id ?? "");
  const [status, setStatus] = useState<EmploymentStatus>(employee?.employment_status ?? "active");
  const [iqamaExpiry, setIqamaExpiry] = useState(employee?.saudi_id_expiry ?? "");
  const [baladiyaExpiry, setBaladiyaExpiry] = useState(employee?.baladiya_expiry ?? "");
  const [bankCode, setBankCode] = useState(employee?.bank_code ?? "");
  const [bank, setBank] = useState(employee?.bank_name ?? "");
  const [iban, setIban] = useState(employee?.iban ?? "");
  const [external, setExternal] = useState(employee?.is_external ?? false);
  const [employer, setEmployer] = useState(employee?.external_employer_name ?? "");
  const [employerPhone, setEmployerPhone] = useState(employee?.external_employer_phone ?? "");
  const [careOf, setCareOf] = useState(employee?.care_of_details ?? "");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLFormElement>(onClose, saving);

  useEffect(() => {
    let active = true;
    Promise.all([listShopOptions(), listJobRoleOptions()])
      .then(([shopRows, roles]) => {
        if (!active) return;
        setShops(shopRows);
        setStoreId((current) => current || shopRows[0]?.id || "");
        setJobRoles(mergeJobRoles(roles, [employee?.job_position]));
      })
      .catch(() => {
        if (active) setError(t.employees.loadError);
      })
      .finally(() => {
        if (active) setShopsReady(true);
      });
    return () => {
      active = false;
    };
  }, [employee?.job_position, t.employees.loadError]);

  function onJobSelect(value: string) {
    if (value !== JOB_ADD_VALUE) {
      setJob(value);
      return;
    }
    const added = window.prompt(t.employees.jobAddPrompt)?.trim() ?? "";
    if (!added) return;
    setJobRoles((current) => mergeJobRoles(current, [added]));
    setJob(added);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!nameEn.trim()) {
      setError(t.employees.nameRequired);
      return;
    }
    if (!storeId) {
      setError(shops.length === 0 ? t.employees.noShops : t.employees.shopRequired);
      return;
    }
    if (!validateIqama(iqama)) {
      setError(t.employees.iqamaDigits);
      return;
    }
    if (!validateMobileNational(phoneNational)) {
      setError(t.employees.phoneDigits);
      return;
    }
    if (invalidIban(iban)) {
      setError(t.employees.ibanInvalid);
      return;
    }

    const phone = formatPhoneE164(phoneDial, phoneNational);

    const input: EmployeeInput = {
      name_en: nameEn,
      name_ar: nameAr,
      email,
      date_of_joining: joining,
      iqama_number: digitsOnly(iqama),
      bank_name: bank,
      bank_code: bankCode,
      iban,
      phone,
      address,
      store_id: storeId,
      job_position: job,
      saudi_id_expiry: iqamaExpiry,
      baladiya_expiry: baladiyaExpiry,
      is_external: external,
      external_employer_name: employer,
      external_employer_phone: employerPhone,
      care_of_details: careOf,
      employment_status: status,
    };

    setSaving(true);
    setError(null);
    try {
      let saved = await saveEmployee(input, employee?.id);
      if (photoFile) {
        try {
          const key = await uploadEntityImage({
            file: photoFile,
            prefix: "employees",
            entityId: saved.id,
            filename: `passport-${Date.now()}.webp`,
            preset: "passport",
          });
          const previousKey = saved.photo_key;
          saved = await updateEmployeePhoto(saved.id, key);
          if (previousKey && previousKey !== key) await deleteR2Object(previousKey);
        } catch {
          setError(t.employees.photoError);
          setSaving(false);
          onSaved(saved);
          return;
        }
      }
      onSaved(saved);
    } catch {
      setError(t.employees.saveError);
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
          {employee ? t.employees.edit : t.employees.add}
        </h2>
        <div className="mt-4 space-y-3">
          <PhotoField
            objectKey={employee?.photo_key}
            pendingFile={photoFile}
            onPick={setPhotoFile}
            preset="passport"
            label={t.employees.photoUpload}
            pendingLabel={t.employees.photoPending}
            uploadLabel={t.employees.photoUpload}
            changeLabel={t.employees.photoChange}
          />
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.nameEn}</span>
            <input required value={nameEn} onChange={(event) => setNameEn(event.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.nameAr}</span>
            <input value={nameAr} onChange={(event) => setNameAr(event.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.shop}</span>
            <select
              value={storeId}
              onChange={(event) => setStoreId(event.target.value)}
              className={fieldClass}
              disabled={!shopsReady || shops.length === 0}
            >
              {shops.length === 0 ? (
                <option value="">{t.employees.noShops}</option>
              ) : (
                shops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {shopLabel(shop)}
                  </option>
                ))
              )}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.job}</span>
            <select
              value={job}
              onChange={(event) => onJobSelect(event.target.value)}
              className={fieldClass}
            >
              <option value="">—</option>
              {jobRoles.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
              <option value={JOB_ADD_VALUE}>{t.employees.jobAdd}</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.status}</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as EmploymentStatus)}
              className={fieldClass}
            >
              <option value="active">{t.employees.statusActive}</option>
              <option value="inactive">{t.employees.statusInactive}</option>
              <option value="terminated">{t.employees.statusTerminated}</option>
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-[7.5rem_1fr]">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.countryCode}</span>
              <select
                value={phoneDial}
                onChange={(event) => setPhoneDial(event.target.value)}
                className={fieldClass}
              >
                {PHONE_CODES.map((code) => (
                  <option key={code.iso} value={code.dial}>
                    +{code.dial}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.phone}</span>
              <input
                value={phoneNational}
                onChange={(event) => setPhoneNational(digitsOnly(event.target.value).slice(0, 10))}
                inputMode="numeric"
                maxLength={10}
                className={`${fieldClass} tabular-nums`}
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.email}</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.address}</span>
            <input value={address} onChange={(event) => setAddress(event.target.value)} className={fieldClass} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.iqama}</span>
              <input
                value={iqama}
                onChange={(event) => setIqama(digitsOnly(event.target.value).slice(0, 10))}
                inputMode="numeric"
                maxLength={10}
                className={`${fieldClass} tabular-nums`}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.joining}</span>
              <input type="date" value={joining} onChange={(event) => setJoining(event.target.value)} className={fieldClass} />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.iqamaExpiry}</span>
              <input type="date" value={iqamaExpiry} onChange={(event) => setIqamaExpiry(event.target.value)} className={fieldClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.baladiyaExpiry}</span>
              <input type="date" value={baladiyaExpiry} onChange={(event) => setBaladiyaExpiry(event.target.value)} className={fieldClass} />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5 sm:col-span-2">
              <span className="text-sm font-medium text-slate-700">{t.employees.bankCode}</span>
              <select
                value={bankByCode(bankCode)?.code ?? bankCode}
                onChange={(event) => {
                  const code = event.target.value;
                  setBankCode(code);
                  if (code) setBank(bankNameForCode(code));
                }}
                className={fieldClass}
              >
                <option value="">{t.employees.bankCodeNone}</option>
                {SAUDI_BANKS.map((item) => (
                  <option key={item.code} value={item.code}>
                    {bankOptionLabel(item.code, dir === "rtl")}
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500">{t.employees.bankCodeHint}</span>
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.bank}</span>
              <input
                value={bank}
                onChange={(event) => setBank(event.target.value)}
                className={fieldClass}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.iban}</span>
              <input
                value={iban}
                onChange={(event) => setIban(event.target.value)}
                placeholder="SA"
                className={`${fieldClass} font-mono tabular-nums`}
              />
            </label>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={external}
              onChange={(event) => setExternal(event.target.checked)}
              className="size-5"
            />
            {t.employees.external}
          </label>
          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.employer}</span>
              <input
                value={employer}
                onChange={(event) => setEmployer(event.target.value)}
                disabled={!external}
                className={`${fieldClass} disabled:cursor-not-allowed disabled:bg-slate-50`}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.employerPhone}</span>
              <input
                value={employerPhone}
                onChange={(event) => setEmployerPhone(event.target.value)}
                disabled={!external}
                className={`${fieldClass} disabled:cursor-not-allowed disabled:bg-slate-50`}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.employees.careOf}</span>
              <input
                value={careOf}
                onChange={(event) => setCareOf(event.target.value)}
                disabled={!external}
                className={`${fieldClass} disabled:cursor-not-allowed disabled:bg-slate-50`}
              />
            </label>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700">
            {t.employees.cancel}
          </button>
          <button
            type="submit"
            disabled={saving || !shopsReady}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.employees.save}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ArchiveEmployeeDialog({
  employee,
  onClose,
  onArchived,
}: {
  employee: Employee;
  onClose: () => void;
  onArchived: () => void;
}) {
  const { t } = useLanguage();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLDivElement>(onClose, saving);

  async function confirm() {
    setSaving(true);
    setError(null);
    try {
      await archiveEmployee(employee.id);
      onArchived();
    } catch {
      setError(t.employees.archiveError);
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
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        tabIndex={-1}
        aria-labelledby="archive-employee-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 id="archive-employee-title" className="text-lg font-semibold text-slate-900">
          {t.employees.archiveTitle}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{t.employees.archiveBody}</p>
        <p className="mt-3 text-base font-semibold text-slate-900">{employee.name_en}</p>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700">
            {t.employees.cancel}
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={saving}
            className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.employees.archive}
          </button>
        </div>
      </div>
    </div>
  );
}
