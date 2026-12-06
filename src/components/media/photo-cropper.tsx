"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useLanguage } from "@/contexts/language-context";
import {
  clampPhotoCropOffset,
  getPhotoCropAspectRatio,
  getPhotoCropCoverScale,
  getPhotoCropOutputSize,
  getPhotoCropTargetSize,
  getPhotoCropSourceRect,
  PHOTO_CROP_PROFILES,
  type PhotoCropProfile,
  type PhotoCropOffset,
  type PhotoCropSize,
} from "@/lib/image/photo-crop";
import { getWebpPreset, type WebpPreset } from "@/lib/image/webp-compress";

type Frame = { width: number; height: number; scale: number };
const DEFAULT_CUSTOM_SIZE: PhotoCropSize = { width: 1000, height: 1000 };

export function PhotoCropper({
  sourceUrl,
  preset,
  initialProfile,
  disabled,
  onCancel,
  onApply,
}: {
  sourceUrl: string;
  preset: WebpPreset;
  initialProfile: PhotoCropProfile;
  disabled: boolean;
  onCancel: () => void;
  onApply: (blob: Blob, dimensions: { width: number; height: number }) => void;
}) {
  const { t } = useLanguage();
  const imageRef = useRef<HTMLImageElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    offset: PhotoCropOffset;
  } | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [offset, setOffset] = useState<PhotoCropOffset>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [profile, setProfile] = useState<PhotoCropProfile>(initialProfile);
  const [customSize, setCustomSize] = useState<PhotoCropSize>(DEFAULT_CUSTOM_SIZE);
  const [error, setError] = useState<string | null>(null);
  const [encoding, setEncoding] = useState(false);

  const resolvedAspectRatio = getPhotoCropAspectRatio(
    profile,
    naturalSize,
    customSize,
  );
  const aspectRatio = resolvedAspectRatio ?? 1;
  const customSizeIsValid =
    profile !== "custom" ||
    (Number.isInteger(customSize.width) &&
      Number.isInteger(customSize.height) &&
      customSize.width >= 1 &&
      customSize.height >= 1 &&
      customSize.width <= 4096 &&
      customSize.height <= 4096);
  const targetSize = customSizeIsValid
    ? getPhotoCropTargetSize(profile, customSize)
    : null;
  const imageWidth =
    naturalSize && frame
      ? naturalSize.width * frame.scale * zoom
      : 0;
  const imageHeight =
    naturalSize && frame
      ? naturalSize.height * frame.scale * zoom
      : 0;
  const displayOffset =
    frame && imageWidth && imageHeight
      ? clampPhotoCropOffset(offset, frame.width, frame.height, imageWidth, imageHeight)
      : offset;
  const cropRect =
    frame && naturalSize && imageWidth && imageHeight
      ? getPhotoCropSourceRect(
          displayOffset,
          frame.width,
          frame.height,
          frame.scale * zoom,
          naturalSize.width,
          naturalSize.height,
        )
      : null;
  const output = getPhotoCropOutputSize(
    aspectRatio,
    Math.min(
      getWebpPreset(preset).maxEdge,
      cropRect
        ? Math.max(1, Math.floor(Math.max(cropRect.width, cropRect.height)))
        : getWebpPreset(preset).maxEdge,
    ),
    targetSize,
  );

  useEffect(() => {
    const viewport = frameRef.current;
    if (!viewport || !naturalSize) return;

    const measure = () => {
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      if (!width || !height) return;
      const scale = getPhotoCropCoverScale(
        naturalSize.width,
        naturalSize.height,
        width,
        height,
      );
      setFrame({ width, height, scale });
      setOffset({
        x: (width - naturalSize.width * scale) / 2,
        y: (height - naturalSize.height * scale) / 2,
      });
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [aspectRatio, naturalSize]);

  function resetCrop() {
    const nextCustomSize = DEFAULT_CUSTOM_SIZE;
    const nextAspectRatio =
      getPhotoCropAspectRatio(initialProfile, naturalSize, nextCustomSize) ?? 1;
    setProfile(initialProfile);
    setCustomSize(nextCustomSize);
    setZoom(1);
    setError(null);

    const width = frameRef.current?.clientWidth ?? frame?.width;
    if (!width || !naturalSize) {
      setOffset({ x: 0, y: 0 });
      return;
    }

    const height = width / nextAspectRatio;
    const scale = getPhotoCropCoverScale(
      naturalSize.width,
      naturalSize.height,
      width,
      height,
    );
    setFrame({ width, height, scale });
    setOffset({
      x: (width - naturalSize.width * scale) / 2,
      y: (height - naturalSize.height * scale) / 2,
    });
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!frame || disabled || encoding) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      offset: displayOffset,
    };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !frame) return;
    setOffset(
      clampPhotoCropOffset(
        {
          x: drag.offset.x + event.clientX - drag.clientX,
          y: drag.offset.y + event.clientY - drag.clientY,
        },
        frame.width,
        frame.height,
        imageWidth,
        imageHeight,
      ),
    );
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  async function applyCrop() {
    const image = imageRef.current;
    if (!image || !frame || !naturalSize || !customSizeIsValid || encoding) return;
    setEncoding(true);
    setError(null);
    try {
      const scale = frame.scale * zoom;
      const rect = getPhotoCropSourceRect(
        displayOffset,
        frame.width,
        frame.height,
        scale,
        naturalSize.width,
        naturalSize.height,
      );
      const canvas = document.createElement("canvas");
      canvas.width = output.width;
      canvas.height = output.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D unavailable");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        image,
        rect.x,
        rect.y,
        rect.width,
        rect.height,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result?.type === "image/webp") resolve(result);
            else if (result) reject(new Error("WebP encoding is unavailable"));
            else reject(new Error("Image crop failed"));
          },
          "image/webp",
          0.96,
        );
      });
      onApply(blob, output);
    } catch {
      setError(t.common.photoCompressError);
    } finally {
      setEncoding(false);
    }
  }

  return (
    <div
      role="group"
      aria-label={t.common.photoCropTitle}
      className="space-y-3 rounded-xl border border-[var(--erp-border)] bg-white p-3"
    >
      <div>
        <p className="text-sm font-semibold text-slate-800">{t.common.photoCropTitle}</p>
        <p className="text-xs text-slate-500">{t.common.photoCropHelp}</p>
      </div>
      <label className="block text-xs text-slate-600">
        {t.common.photoCropProfile}
        <select
          value={profile}
          disabled={!naturalSize || disabled || encoding}
          onChange={(event) => {
            setProfile(event.target.value as PhotoCropProfile);
            setError(null);
          }}
          className="mt-1 block min-h-10 w-full rounded-lg border border-[var(--erp-border)] bg-white px-3 text-sm text-slate-800"
        >
          {(Object.keys(PHOTO_CROP_PROFILES) as PhotoCropProfile[]).map((option) => (
            <option key={option} value={option}>
              {t.common.photoCropProfiles[option]}
            </option>
          ))}
        </select>
      </label>
      {profile === "custom" ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-slate-600">
            {t.common.photoCropWidth}
            <input
              type="number"
              min="1"
              max="4096"
              step="1"
              value={customSize.width}
              disabled={!naturalSize || disabled || encoding}
              onChange={(event) => {
                setCustomSize((current) => ({
                  ...current,
                  width: Number(event.target.value),
                }));
              }}
              className="mt-1 block min-h-10 w-full rounded-lg border border-[var(--erp-border)] px-3 text-sm"
            />
          </label>
          <label className="block text-xs text-slate-600">
            {t.common.photoCropHeight}
            <input
              type="number"
              min="1"
              max="4096"
              step="1"
              value={customSize.height}
              disabled={!naturalSize || disabled || encoding}
              onChange={(event) => {
                setCustomSize((current) => ({
                  ...current,
                  height: Number(event.target.value),
                }));
              }}
              className="mt-1 block min-h-10 w-full rounded-lg border border-[var(--erp-border)] px-3 text-sm"
            />
          </label>
        </div>
      ) : null}
      <div
        ref={frameRef}
        className="relative mx-auto w-full max-w-[320px] overflow-hidden bg-slate-950 touch-none select-none"
        style={{ aspectRatio: String(aspectRatio) }}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imageRef}
          src={sourceUrl}
          alt=""
          draggable={false}
          className={`pointer-events-none absolute max-w-none ${
            naturalSize ? "" : "invisible"
          }`}
          style={{
            width: imageWidth,
            height: imageHeight,
            left: displayOffset.x,
            top: displayOffset.y,
          }}
          onLoad={(event) => {
            setNaturalSize({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            });
          }}
          onError={() => setError(t.common.photoCompressError)}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
        >
          {Array.from({ length: 9 }, (_, index) => (
            <span
              key={index}
              className={`border-white/40 ${
                index % 3 < 2 ? "border-r" : ""
              } ${index < 6 ? "border-b" : ""}`}
            />
          ))}
        </div>
      </div>
      <label className="block text-xs text-slate-600">
        {t.common.photoCropZoom}
        <input
          type="range"
          min="1"
          max="3"
          step="0.05"
          value={zoom}
          disabled={!naturalSize || !frame || disabled || encoding}
          onChange={(event) => setZoom(Number(event.target.value))}
          className="mt-1 block w-full"
        />
      </label>
      <p className="text-xs tabular-nums text-slate-600">
        {t.common.photoCropOutput
          .replace("{w}", String(output.width))
          .replace("{h}", String(output.height))}
      </p>
      {error ? (
        <p role="alert" className="text-xs text-red-700">{error}</p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={resetCrop}
          disabled={!naturalSize || disabled || encoding}
          className="min-h-10 rounded-lg border border-[var(--erp-border)] px-3 text-sm text-slate-700 disabled:opacity-60"
        >
          {t.common.photoCropReset}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={disabled || encoding}
          className="min-h-10 rounded-lg border border-[var(--erp-border)] px-3 text-sm text-slate-700 disabled:opacity-60"
        >
          {t.common.photoCropCancel}
        </button>
        <button
          type="button"
          data-testid="photo-crop-apply"
          onClick={() => void applyCrop()}
          disabled={!naturalSize || !frame || !customSizeIsValid || disabled || encoding}
          className="min-h-10 rounded-lg bg-[var(--erp-primary)] px-3 text-sm font-medium text-white disabled:opacity-60"
        >
          {t.common.photoCropApply}
        </button>
      </div>
    </div>
  );
}
