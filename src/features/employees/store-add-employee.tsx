"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PhotoField } from "@/components/media/photo-field";
import { useLanguage } from "@/contexts/language-context";
import { getMyAssignedStore, invalidIban, listJobRoleOptions, submitPendingEmployee } from "./api";
import {
  digitsOnly,
  formatPhoneE164,
  validateIqama,
  validateMobileNational,
} from "./field-validation";
import { JOB_ADD_VALUE, mergeJobRoles } from "./job-roles";
import { DEFAULT_PHONE_DIAL, PHONE_CODES } from "./phone-codes";
import { attachPendingEmployeePhoto, PendingEmployeePhotoError } from "./pending-employee-photo";
import { SAUDI_BANKS, bankNameForCode, bankOptionLabel } from "./saudi-banks";
import type { EmploymentStatus, ShopOption } from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

export function StoreAddEmployeeForm() {
  const { t, dir } = useLanguage();
  const [shop, setShop] = useState<ShopOption | null>(null);
  const [loadingShop, setLoadingShop] = useState(true);
  const [shopError, setShopError] = useState<string | null>(null);
  const [jobRoles, setJobRoles] = useState<string[]>(() => mergeJobRoles());
  const [nameEn, setNameEn] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [phoneDial, setPhoneDial] = useState(DEFAULT_PHONE_DIAL);
  const [phoneNational, setPhoneNational] = useState("");
  const [email, setEmail] = useState("");
  const [job, setJob] = useState("");
  const [joining, setJoining] = useState("");
  const [iqama, setIqama] = useState("");
  const [address, setAddress] = useState("");
  const [status, setStatus] = useState<EmploymentStatus>("active");
  const [iqamaExpiry, setIqamaExpiry] = useState("");
  const [baladiyaExpiry, setBaladiyaExpiry] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [bank, setBank] = useState("");
  const [iban, setIban] = useState("");
  const [external, setExternal] = useState(false);
  const [employer, setEmployer] = useState("");
  const [employerPhone, setEmployerPhone] = useState("");
  const [careOf, setCareOf] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoEditing, setPhotoEditing] = useState(false);
  const [photoRetry, setPhotoRetry] = useState<{
    employeeId: string;
    code: string;
    file: File;
    objectKey: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getMyAssignedStore(), listJobRoleOptions()])
      .then(([row, roles]) => {
        if (!active) return;
        setShop(row);
        setJobRoles(mergeJobRoles(roles));
        if (!row) setShopError(t.storeAdd.noShop);
      })
      .catch(() => {
        if (active) setShopError(t.storeAdd.loadShopError);
      })
      .finally(() => {
        if (active) setLoadingShop(false);
      });
    return () => {
      active = false;
    };
  }, [t.storeAdd.loadShopError, t.storeAdd.noShop]);

  useEffect(() => {
    if (!photoRetry) return;
    function warnBeforeLeaving(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [photoRetry]);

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

  function finish(code: string) {
    setSuccess(t.storeAdd.success.replace("{code}", code));
    setPhotoRetry(null);
    setPhotoFile(null);
    setNameEn("");
    setNameAr("");
    setPhoneDial(DEFAULT_PHONE_DIAL);
    setPhoneNational("");
    setEmail("");
    setJob("");
    setJoining("");
    setIqama("");
    setAddress("");
    setStatus("active");
    setIqamaExpiry("");
    setBaladiyaExpiry("");
    setBankCode("");
    setBank("");
    setIban("");
    setExternal(false);
    setEmployer("");
    setEmployerPhone("");
    setCareOf("");
    setError(null);
  }

  async function savePhoto(retry: NonNullable<typeof photoRetry>) {
    try {
      await attachPendingEmployeePhoto(retry.employeeId, retry.file, retry.objectKey);
      finish(retry.code);
    } catch (error) {
      const objectKey = error instanceof PendingEmployeePhotoError ? error.objectKey : retry.objectKey;
      setPhotoRetry({ ...retry, objectKey });
      setError(t.storeAdd.photoError.replace("{code}", retry.code));
    }
  }

  async function retryPhoto() {
    if (!photoRetry || saving) return;
    setSaving(true);
    setError(null);
    try {
      await savePhoto(photoRetry);
    } finally {
      setSaving(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (saving || photoRetry || photoEditing) return;
    setSuccess(null);
    if (!nameEn.trim()) {
      setError(t.employees.nameRequired);
      return;
    }
    if (!shop) {
      setError(t.storeAdd.noShop);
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

    setSaving(true);
    setError(null);
    try {
      const saved = await submitPendingEmployee(
        {
          name_en: nameEn,
          name_ar: nameAr,
          email,
          date_of_joining: joining,
          iqama_number: digitsOnly(iqama),
          phone,
          job_position: job,
          address,
          employment_status: status,
          saudi_id_expiry: iqamaExpiry,
          baladiya_expiry: baladiyaExpiry,
          bank_code: bankCode,
          bank_name: bank,
          iban,
          is_external: external,
          external_employer_name: employer,
          external_employer_phone: employerPhone,
          care_of_details: careOf,
        },
        shop.id,
      );
      const code = saved.employee_code ?? saved.id;
      if (photoFile) {
        const retry = { employeeId: saved.id, code, file: photoFile, objectKey: null };
        setPhotoRetry(retry);
        await savePhoto(retry);
      } else {
        finish(code);
      }
    } catch {
      setError(t.storeAdd.saveError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {!photoRetry && !saving && <Link
        href="/home"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--erp-border)] bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        <ArrowLeft className={`size-4 ${dir === "rtl" ? "rotate-180" : ""}`} />
        {t.common.back}
      </Link>}

      <form
        onSubmit={onSubmit}
        data-testid="store-add-employee-form"
        className="space-y-3 rounded-xl border border-[var(--erp-border)] bg-white p-5"
      >
        <div>
          <h1 className="text-xl font-semibold text-slate-900">{t.store.tiles.addEmployee}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.storeAdd.subtitle}</p>
        </div>

        {loadingShop ? (
          <p className="text-sm text-slate-500">{t.common.loading}</p>
        ) : shop ? (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
            {t.employees.shop}:{" "}
            <span className="font-medium">
              {shop.store_code ? `${shop.store_code} · ` : ""}
              {dir === "rtl" && shop.name_ar ? shop.name_ar : shop.name_en}
            </span>
          </p>
        ) : (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {shopError ?? t.storeAdd.noShop}
          </p>
        )}

        {!photoRetry && <fieldset className="space-y-3" disabled={!shop || saving}>
        <PhotoField
          objectKey={null}
          pendingFile={photoFile}
          onPick={setPhotoFile}
          onEditingChange={setPhotoEditing}
          preset="passport"
          cropProfile="passport"
          label={t.employees.photoUpload}
          pendingLabel={t.employees.photoPending}
          uploadLabel={t.employees.photoUpload}
          changeLabel={t.employees.photoChange}
          clearLabel={t.storeAdd.removePhoto}
          onClear={() => setPhotoFile(null)}
        />
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.nameEn}</span>
          <input
            required
            data-testid="employee-name-en"
            value={nameEn}
            onChange={(event) => setNameEn(event.target.value)}
            className={fieldClass}
            disabled={!shop}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.status}</span>
          <select
            data-testid="employee-status"
            value={status}
            onChange={(event) => setStatus(event.target.value as EmploymentStatus)}
            className={fieldClass}
          >
            <option value="active">{t.employees.statusActive}</option>
            <option value="inactive">{t.employees.statusInactive}</option>
            <option value="terminated">{t.employees.statusTerminated}</option>
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.nameAr}</span>
          <input
            value={nameAr}
            onChange={(event) => setNameAr(event.target.value)}
            className={fieldClass}
            disabled={!shop}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.address}</span>
          <input value={address} onChange={(event) => setAddress(event.target.value)} className={fieldClass} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.job}</span>
          <select
            value={job}
            onChange={(event) => onJobSelect(event.target.value)}
            className={fieldClass}
            disabled={!shop}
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
        <div className="grid gap-3 sm:grid-cols-[7.5rem_1fr]">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.countryCode}</span>
            <select
              value={phoneDial}
              onChange={(event) => setPhoneDial(event.target.value)}
              className={fieldClass}
              disabled={!shop}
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
              data-testid="employee-phone"
              value={phoneNational}
              onChange={(event) => setPhoneNational(digitsOnly(event.target.value).slice(0, 10))}
              inputMode="numeric"
              maxLength={10}
              className={`${fieldClass} tabular-nums`}
              disabled={!shop}
            />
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
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-slate-700">{t.employees.bankCode}</span>
            <select value={bankCode} onChange={(event) => {
              const code = event.target.value;
              setBankCode(code);
              if (code) setBank(bankNameForCode(code));
            }} className={fieldClass}>
              <option value="">{t.employees.bankCodeNone}</option>
              {SAUDI_BANKS.map((item) => (
                <option key={item.code} value={item.code}>{bankOptionLabel(item.code, dir === "rtl")}</option>
              ))}
            </select>
            <span className="text-xs text-slate-500">{t.employees.bankCodeHint}</span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.bank}</span>
            <input value={bank} onChange={(event) => setBank(event.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.iban}</span>
            <input value={iban} onChange={(event) => setIban(event.target.value)} placeholder="SA" className={`${fieldClass} font-mono tabular-nums`} />
          </label>
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={external} onChange={(event) => setExternal(event.target.checked)} className="size-5" />
          {t.employees.external}
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.employer}</span>
          <input value={employer} onChange={(event) => setEmployer(event.target.value)} disabled={!external} className={`${fieldClass} disabled:bg-slate-50`} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.employerPhone}</span>
          <input value={employerPhone} onChange={(event) => setEmployerPhone(event.target.value)} disabled={!external} className={`${fieldClass} disabled:bg-slate-50`} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.careOf}</span>
          <input value={careOf} onChange={(event) => setCareOf(event.target.value)} disabled={!external} className={`${fieldClass} disabled:bg-slate-50`} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-slate-700">{t.employees.email}</span>
          <input
            type="email"
            data-testid="employee-email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={fieldClass}
            disabled={!shop}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.iqama}</span>
            <input
              data-testid="employee-iqama"
              value={iqama}
              onChange={(event) => setIqama(digitsOnly(event.target.value).slice(0, 10))}
              inputMode="numeric"
              maxLength={10}
              className={`${fieldClass} tabular-nums`}
              disabled={!shop}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.employees.joining}</span>
            <input
              type="date"
              value={joining}
              onChange={(event) => setJoining(event.target.value)}
              className={fieldClass}
              disabled={!shop}
            />
          </label>
        </div>
        </fieldset>}

        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {success}
          </p>
        )}

        {photoRetry ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving} onClick={() => void retryPhoto()} className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60">
              {saving ? t.common.loading : t.storeAdd.retryPhoto}
            </button>
            <button type="button" disabled={saving} onClick={() => finish(photoRetry.code)} className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700 disabled:opacity-60">
              {t.storeAdd.finishWithoutPhoto}
            </button>
          </div>
        ) : <button
          type="submit"
          data-testid="employee-submit"
          disabled={saving || !shop || photoEditing}
          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? t.common.loading : t.storeAdd.submit}
        </button>}
      </form>
    </div>
  );
}
