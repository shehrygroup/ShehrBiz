"use client";

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { PhotoCamera } from "@/components/media/photo-camera";
import { PhotoCropper } from "@/components/media/photo-cropper";
import { PrivateR2Image } from "@/components/media/private-r2-image";
import { useLanguage } from "@/contexts/language-context";
import {
  compressToWebpDetailed,
  formatBytes,
  getWebpPreset,
  type CompressResult,
  type WebpPreset,
} from "@/lib/image/webp-compress";
import type { PhotoCropProfile } from "@/lib/image/photo-crop";

export function PhotoField({
  objectKey,
  pendingFile,
  onPick,
  label,
  pendingLabel,
  uploadLabel,
  changeLabel,
  clearLabel,
  onClear,
  preset = "document",
  cropProfile,
  onEditingChange,
}: {
  objectKey: string | null | undefined;
  pendingFile: File | null;
  onPick: (file: File | null) => void;
  label: string;
  pendingLabel: string;
  uploadLabel: string;
  changeLabel: string;
  clearLabel?: string;
  onClear?: () => void;
  /** passport = card photos (<60KB); document = scans/receipts (<150KB). */
  preset?: WebpPreset;
  cropProfile?: PhotoCropProfile;
  onEditingChange?: (editing: boolean) => void;
}) {
  const { t } = useLanguage();
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(false);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [meta, setMeta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const initialCropProfile =
    cropProfile ?? (preset === "passport" ? "passport" : "document");

  useEffect(() => {
    onEditingChange?.(Boolean(cropSource || cameraOpen || compressing));
  }, [cropSource, cameraOpen, compressing, onEditingChange]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  useEffect(() => {
    if (!cropSource) return;
    return () => URL.revokeObjectURL(cropSource);
  }, [cropSource]);

  function resetPreview() {
    setPreview(null);
    setMeta(null);
    setError(null);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/") || file.size === 0) {
      setError(t.common.photoFileUnsupported);
      return;
    }

    setError(null);
    setCropSource(URL.createObjectURL(file));
  }

  async function handleCrop(
    blob: Blob,
    _dimensions: { width: number; height: number },
  ) {
    if (!mountedRef.current) return;
    setCompressing(true);
    setError(null);
    try {
      const maxBytes = getWebpPreset(preset).maxBytes;
      // Always run the WebP budget pass so size/quality/dimensions stay accurate.
      const result: CompressResult = await compressToWebpDetailed(blob, preset);
      if (result.bytes > maxBytes || result.blob.type !== "image/webp") {
        throw new Error("Compressed image exceeds the configured size limit");
      }
      const compressed = new File([result.blob], "photo.webp", {
        type: "image/webp",
        lastModified: Date.now(),
      });
      // Mark so uploadEntityImage can skip a second lossy pass.
      Object.defineProperty(compressed, "__sehryCompressed", {
        value: true,
        enumerable: false,
      });
      if (!mountedRef.current) return;
      setPreview({ file: compressed, url: URL.createObjectURL(result.blob) });
      setMeta(
        t.common.photoCompressed
          .replace("{size}", formatBytes(result.bytes))
          .replace("{quality}", String(Math.round(result.quality * 100)))
          .replace("{w}", String(result.width))
          .replace("{h}", String(result.height)),
      );
      onPick(compressed);
      setCropSource(null);
    } catch {
      if (mountedRef.current) setError(t.common.photoCompressError);
    } finally {
      if (mountedRef.current) setCompressing(false);
    }
  }

  function handleClear() {
    resetPreview();
    setCropSource(null);
    if (galleryInputRef.current) galleryInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    onPick(null);
    onClear?.();
  }

  const activePreview = preview?.file === pendingFile ? preview : null;
  const canClear = Boolean(clearLabel && onClear && (objectKey || pendingFile));
  const previewAspect =
    initialCropProfile === "passport" || preset === "passport"
      ? "35 / 45"
      : initialCropProfile === "idCard"
        ? "85.6 / 54"
        : initialCropProfile === "profile"
          ? "1 / 1"
          : "4 / 3";

  return (
    <div className="space-y-2">
      <span className="text-sm font-medium text-slate-700">{label}</span>
      <div
        className="mx-auto w-full max-w-[220px] overflow-hidden rounded-xl border border-[var(--erp-border)] bg-slate-50"
        style={{ aspectRatio: previewAspect }}
      >
        {activePreview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activePreview.url}
            alt=""
            className="h-full w-full object-contain"
          />
        ) : (
          <PrivateR2Image
            objectKey={objectKey}
            alt={label}
            className="h-full w-full object-contain"
            fallback={
              <div className="flex h-full items-center justify-center px-4 text-center text-sm text-slate-500">
                {pendingLabel}
              </div>
            }
          />
        )}
      </div>
      {cropSource ? (
        <PhotoCropper
          key={`${cropSource}:${initialCropProfile}`}
          sourceUrl={cropSource}
          preset={preset}
          initialProfile={initialCropProfile}
          disabled={compressing}
          onCancel={() => {
            setCropSource(null);
            setError(null);
          }}
          onApply={(blob, dimensions) => void handleCrop(blob, dimensions)}
        />
      ) : null}
      {cameraOpen ? (
        <PhotoCamera
          onCancel={() => setCameraOpen(false)}
          onCapture={(file) => {
            setCameraOpen(false);
            setError(null);
            setCropSource(URL.createObjectURL(file));
          }}
          onUseDevicePicker={() => {
            setCameraOpen(false);
            cameraInputRef.current?.click();
          }}
        />
      ) : null}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="photo-gallery-input"
        onChange={(event) => void handleChange(event)}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => void handleChange(event)}
      />
      {compressing ? (
        <p className="text-xs text-slate-500">{t.common.photoCompressing}</p>
      ) : null}
      {meta && activePreview && !compressing ? (
        <p className="text-xs tabular-nums text-emerald-700">{meta}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={compressing}
          onClick={() => galleryInputRef.current?.click()}
          aria-label={`${objectKey || pendingFile ? changeLabel : uploadLabel}: ${t.common.photoGallery}`}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700 disabled:opacity-60"
        >
          {objectKey || pendingFile ? changeLabel : t.common.photoGallery}
        </button>
        <button
          type="button"
          disabled={compressing}
          onClick={() => {
            setError(null);
            setCameraOpen(true);
          }}
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700 disabled:opacity-60"
        >
          {t.common.photoCamera}
        </button>
        {canClear ? (
          <button
            type="button"
            disabled={compressing}
            onClick={handleClear}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--erp-border)] px-4 text-sm font-medium text-slate-700 disabled:opacity-60"
          >
            {clearLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
