"use client";

import { FormEvent, useState } from "react";
import { useModalFocus } from "@/components/ui/use-modal-focus";
import { PhotoField } from "@/components/media/photo-field";
import { useLanguage } from "@/contexts/language-context";
import { deleteR2Object, uploadEntityImage } from "@/lib/r2/upload-client";
import {
  saveVehicle,
  softDeleteVehicle,
  updateVehicleAssets,
} from "./api";
import type {
  DriverRef,
  ShopRef,
  Vehicle,
  VehicleInput,
  VehicleStatus,
} from "./types";

const fieldClass =
  "min-h-11 w-full rounded-xl border border-[var(--erp-border)] bg-white px-3 text-base text-slate-900 outline-none ring-[var(--erp-primary)] focus:ring-2";

export function VehicleFormDialog({
  vehicle,
  shops,
  drivers,
  onClose,
  onSaved,
}: {
  vehicle: Vehicle | null;
  shops: ShopRef[];
  drivers: DriverRef[];
  onClose: () => void;
  onSaved: (row: Vehicle) => void;
}) {
  const { t, dir } = useLanguage();
  const [plateEn, setPlateEn] = useState(vehicle?.plate_en ?? "");
  const [plateAr, setPlateAr] = useState(vehicle?.plate_ar ?? "");
  const [model, setModel] = useState(vehicle?.model ?? "");
  const [chassis, setChassis] = useState(vehicle?.chassis_no ?? "");
  const [storeId, setStoreId] = useState(vehicle?.store_id ?? "");
  const [driverId, setDriverId] = useState(vehicle?.assigned_employee_id ?? "");
  const [status, setStatus] = useState<VehicleStatus>(vehicle?.status ?? "active");
  const [istimaraExpiry, setIstimaraExpiry] = useState(vehicle?.istimara_expiry ?? "");
  const [insuranceExpiry, setInsuranceExpiry] = useState(vehicle?.insurance_expiry ?? "");
  const [fahasExpiry, setFahasExpiry] = useState(vehicle?.fahas_expiry ?? "");
  const [operatingExpiry, setOperatingExpiry] = useState(
    vehicle?.operating_card_expiry ?? "",
  );
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [istimaraFile, setIstimaraFile] = useState<File | null>(null);
  const [insuranceFile, setInsuranceFile] = useState<File | null>(null);
  const [fahasFile, setFahasFile] = useState<File | null>(null);
  const [operatingFile, setOperatingFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dialogRef = useModalFocus<HTMLFormElement>(onClose, saving);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!plateEn.trim() && !plateAr.trim()) {
      setError(t.vehicles.plateRequired);
      return;
    }

    const input: VehicleInput = {
      plate_en: plateEn,
      plate_ar: plateAr,
      model,
      chassis_no: chassis,
      store_id: storeId,
      assigned_employee_id: driverId,
      status,
      istimara_expiry: istimaraExpiry,
      insurance_expiry: insuranceExpiry,
      fahas_expiry: fahasExpiry,
      operating_card_expiry: operatingExpiry,
    };

    setSaving(true);
    setError(null);
    try {
      let saved = await saveVehicle(input, vehicle?.id);
      const uploadedKeys: string[] = [];
      const replacementKeys: string[] = [];
      const assets: {
        photo_key?: string;
        istimara_key?: string;
        insurance_key?: string;
        fahas_key?: string;
        operating_card_key?: string;
      } = {};

      async function stage(
        file: File | null,
        field: keyof typeof assets,
        filename: string,
        previousKey: string | null,
        preset: "passport" | "document",
      ) {
        if (!file) return;
        try {
          const key = await uploadEntityImage({
            file,
            prefix: "vehicles",
            entityId: saved.id,
            filename,
            preset,
          });
          uploadedKeys.push(key);
          assets[field] = key;
          if (previousKey && previousKey !== key) replacementKeys.push(previousKey);
        } catch {
          throw new Error(field === "photo_key" ? "photo" : "document");
        }
      }

      try {
        await stage(
          photoFile,
          "photo_key",
          `photo-${Date.now()}.webp`,
          saved.photo_key,
          "passport",
        );
        await stage(
          istimaraFile,
          "istimara_key",
          `istimara-${Date.now()}.webp`,
          saved.istimara_key,
          "document",
        );
        await stage(
          insuranceFile,
          "insurance_key",
          `insurance-${Date.now()}.webp`,
          saved.insurance_key,
          "document",
        );
        await stage(
          fahasFile,
          "fahas_key",
          `fahas-${Date.now()}.webp`,
          saved.fahas_key,
          "document",
        );
        await stage(
          operatingFile,
          "operating_card_key",
          `operating-card-${Date.now()}.webp`,
          saved.operating_card_key,
          "document",
        );
        if (uploadedKeys.length > 0) {
          saved = await updateVehicleAssets(saved.id, assets);
          await Promise.allSettled(replacementKeys.map(deleteR2Object));
        }
      } catch {
        await Promise.allSettled(uploadedKeys.map(deleteR2Object));
        setError(t.vehicles.docError);
        setSaving(false);
        onSaved(saved);
        return;
      }

      onSaved(saved);
    } catch {
      setError(t.vehicles.saveError);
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
          {vehicle ? t.vehicles.edit : t.vehicles.add}
        </h2>

        <div className="mt-4 space-y-3">
          <PhotoField
            objectKey={vehicle?.photo_key}
            pendingFile={photoFile}
            onPick={setPhotoFile}
            preset="passport"
            label={t.vehicles.photo}
            pendingLabel={t.vehicles.photoPending}
            uploadLabel={t.vehicles.photoUpload}
            changeLabel={t.vehicles.photoChange}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.vehicles.plateEn}</span>
              <input value={plateEn} onChange={(e) => setPlateEn(e.target.value)} className={fieldClass} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-slate-700">{t.vehicles.plateAr}</span>
              <input value={plateAr} onChange={(e) => setPlateAr(e.target.value)} className={fieldClass} />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.vehicles.model}</span>
            <input value={model} onChange={(e) => setModel(e.target.value)} className={fieldClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.vehicles.chassis}</span>
            <input value={chassis} onChange={(e) => setChassis(e.target.value)} className={fieldClass} />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.vehicles.shop}</span>
            <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className={fieldClass}>
              <option value="">{t.vehicles.noShop}</option>
              {shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.store_code ? `${shop.store_code} · ${shop.name_en}` : shop.name_en}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.vehicles.driver}</span>
            <select value={driverId} onChange={(e) => setDriverId(e.target.value)} className={fieldClass}>
              <option value="">{t.vehicles.noDriver}</option>
              {drivers.map((driver) => {
                const label =
                  dir === "rtl" && driver.name_ar ? driver.name_ar : driver.name_en;
                return (
                  <option key={driver.id} value={driver.id}>
                    {driver.employee_code ? `${driver.employee_code} · ${label}` : label}
                  </option>
                );
              })}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-700">{t.vehicles.status}</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as VehicleStatus)}
              className={fieldClass}
            >
              <option value="active">{t.vehicles.statusActive}</option>
              <option value="inactive">{t.vehicles.statusInactive}</option>
            </select>
          </label>

          <div className="space-y-3 rounded-xl border border-[var(--erp-border)] p-3">
            <p className="text-sm font-semibold text-slate-800">{t.vehicles.documents}</p>
            <DocSlot
              label={t.vehicles.istimara}
              expiry={istimaraExpiry}
              onExpiry={setIstimaraExpiry}
              objectKey={vehicle?.istimara_key}
              file={istimaraFile}
              onFile={setIstimaraFile}
            />
            <DocSlot
              label={t.vehicles.insurance}
              expiry={insuranceExpiry}
              onExpiry={setInsuranceExpiry}
              objectKey={vehicle?.insurance_key}
              file={insuranceFile}
              onFile={setInsuranceFile}
            />
            <DocSlot
              label={t.vehicles.fahas}
              expiry={fahasExpiry}
              onExpiry={setFahasExpiry}
              objectKey={vehicle?.fahas_key}
              file={fahasFile}
              onFile={setFahasFile}
            />
            <DocSlot
              label={t.vehicles.operatingCard}
              expiry={operatingExpiry}
              onExpiry={setOperatingExpiry}
              objectKey={vehicle?.operating_card_key}
              file={operatingFile}
              onFile={setOperatingFile}
            />
          </div>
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
            {t.vehicles.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-xl bg-[var(--erp-primary)] px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.vehicles.save}
          </button>
        </div>
      </form>
    </div>
  );
}

function DocSlot({
  label,
  expiry,
  onExpiry,
  objectKey,
  file,
  onFile,
}: {
  label: string;
  expiry: string;
  onExpiry: (value: string) => void;
  objectKey: string | null | undefined;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="space-y-2 rounded-lg bg-[var(--erp-canvas)] p-2">
      <p className="text-sm font-medium text-slate-700">{label}</p>
      <input
        type="date"
        value={expiry}
        onChange={(event) => onExpiry(event.target.value)}
        className={`${fieldClass} tabular-nums`}
      />
      <PhotoField
        objectKey={objectKey}
        pendingFile={file}
        onPick={onFile}
        preset="document"
        label={t.vehicles.docImage}
        pendingLabel={t.vehicles.docPending}
        uploadLabel={t.vehicles.docUpload}
        changeLabel={t.vehicles.docChange}
      />
    </div>
  );
}

export function VehicleArchiveDialog({
  vehicle,
  onClose,
  onArchived,
}: {
  vehicle: Vehicle;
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
      await softDeleteVehicle(vehicle.id);
      onArchived(vehicle.id);
    } catch {
      setError(t.vehicles.archiveError);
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
        <h2 className="text-lg font-semibold text-slate-900">{t.vehicles.archiveTitle}</h2>
        <p className="mt-2 text-sm text-slate-600">{t.vehicles.archiveBody}</p>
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
            {t.vehicles.cancel}
          </button>
          <button
            type="button"
            onClick={() => void onConfirm()}
            disabled={saving}
            className="min-h-11 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? t.common.loading : t.vehicles.archive}
          </button>
        </div>
      </div>
    </div>
  );
}
