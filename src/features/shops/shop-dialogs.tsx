"use client";

import { FormEvent, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { PhotoField } from "@/components/media/photo-field";
import { deleteR2Object, uploadEntityImage } from "@/lib/r2/upload-client";
import { invalidMapUrl, saveShop, archiveShop, updateShopPhoto } from "./api";
import type { Shop, ShopInput } from "./types";
import { useLanguage } from "@/contexts/language-context";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

export function ShopFormDialog({
  shop,
  onClose,
  onSaved,
}: {
  shop: Shop | null;
  onClose: () => void;
  onSaved: (shop: Shop) => void;
}) {
  const { t } = useLanguage();
  const [nameEn, setNameEn] = useState(shop?.name_en ?? "");
  const [nameAr, setNameAr] = useState(shop?.name_ar ?? "");
  const [category, setCategory] = useState(shop?.category ?? "");
  const [mapUrl, setMapUrl] = useState(shop?.google_map_url ?? "");
  const [crExpiry, setCrExpiry] = useState(shop?.cr_expiry ?? "");
  const [licenseExpiry, setLicenseExpiry] = useState(shop?.license_expiry ?? "");
  const [rentExpiry, setRentExpiry] = useState(shop?.rent_expiry ?? "");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLFormElement>(onClose, saving);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!nameEn.trim()) {
      setError(t.shops.nameRequired);
      return;
    }
    if (invalidMapUrl(mapUrl)) {
      setError(t.shops.mapInvalid);
      return;
    }

    const input: ShopInput = {
      name_en: nameEn,
      name_ar: nameAr,
      category,
      google_map_url: mapUrl,
      cr_expiry: crExpiry,
      license_expiry: licenseExpiry,
      rent_expiry: rentExpiry,
    };

    setSaving(true);
    setError(null);
    try {
      let saved = await saveShop(input, shop?.id);
      if (photoFile) {
        let uploadedKey: string | null = null;
        try {
          uploadedKey = await uploadEntityImage({
            file: photoFile,
            prefix: "stores",
            entityId: saved.id,
            filename: `shop-photo-${Date.now()}.webp`,
            preset: "passport",
          });
          const previousKey = saved.photo_key;
          saved = await updateShopPhoto(saved.id, uploadedKey);
          if (previousKey && previousKey !== uploadedKey) {
            await deleteR2Object(previousKey).catch(() => undefined);
          }
        } catch {
          if (uploadedKey) await deleteR2Object(uploadedKey).catch(() => undefined);
          setError(t.shops.photoError);
          setSaving(false);
          onSaved(saved);
          return;
        }
      }
      onSaved(saved);
    } catch {
      setError(t.shops.saveError);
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
          {shop ? t.shops.edit : t.shops.add}
        </h2>
        <div className="mt-4 space-y-3">
          <PhotoField
            objectKey={shop?.photo_key}
            pendingFile={photoFile}
            onPick={setPhotoFile}
            preset="passport"
            label={t.shops.photoUpload}
            pendingLabel={t.shops.photoPending}
            uploadLabel={t.shops.photoUpload}
            changeLabel={t.shops.photoChange}
          />
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.shops.nameEn}</span>
            <input
              required
              value={nameEn}
              onChange={(event) => setNameEn(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.shops.nameAr}</span>
            <input
              value={nameAr}
              onChange={(event) => setNameAr(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.shops.category}</span>
            <input
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.shops.map}</span>
            <input
              inputMode="url"
              value={mapUrl}
              onChange={(event) => setMapUrl(event.target.value)}
              placeholder="https://"
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.shops.crExpiry}</span>
            <input
              type="date"
              value={crExpiry}
              onChange={(event) => setCrExpiry(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.shops.licenseExpiry}</span>
            <input
              type="date"
              value={licenseExpiry}
              onChange={(event) => setLicenseExpiry(event.target.value)}
              className={fieldClass}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.shops.rentExpiry}</span>
            <input
              type="date"
              value={rentExpiry}
              onChange={(event) => setRentExpiry(event.target.value)}
              className={fieldClass}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.shops.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.shops.save}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ArchiveShopDialog({
  shop,
  onClose,
  onArchived,
}: {
  shop: Shop;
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
      await archiveShop(shop.id);
      onArchived();
    } catch {
      setError(t.shops.archiveError);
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
        aria-labelledby="archive-shop-title"
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-[var(--erp-border)] bg-white p-5 shadow-xl"
      >
        <h2 id="archive-shop-title" className="text-lg font-semibold text-slate-900">
          {t.shops.archiveTitle}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{t.shops.archiveBody}</p>
        <p className="mt-3 text-base font-semibold text-slate-900">{shop.name_en}</p>
        {error && (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700"
          >
            {t.shops.cancel}
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={saving}
            className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.shops.archive}
          </button>
        </div>
      </div>
    </div>
  );
}
