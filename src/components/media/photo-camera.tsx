"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/contexts/language-context";
import { useModalFocus } from "@/components/ui/use-modal-focus";

type CameraErrorKind = "permission" | "unavailable" | "busy" | "capture" | "generic";

function getCameraErrorKind(error: unknown): CameraErrorKind {
  const name =
    error && typeof error === "object" && "name" in error
      ? String(error.name)
      : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "permission";
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "unavailable";
  }
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "generic";
}

export function PhotoCamera({
  onCapture,
  onCancel,
  onUseDevicePicker,
}: {
  onCapture: (file: File) => void;
  onCancel: () => void;
  onUseDevicePicker: () => void;
}) {
  const { t } = useLanguage();
  const videoRef = useRef<HTMLVideoElement>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<CameraErrorKind | null>(null);
  const [starting, setStarting] = useState(true);
  const [videoReady, setVideoReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const dialogRef = useModalFocus<HTMLElement>(onCancel, capturing);

  useEffect(() => {
    const video = videoRef.current;
    let disposed = false;
    let stream: MediaStream | null = null;
    const devices = navigator.mediaDevices;

    async function refreshCameras() {
      if (!devices?.enumerateDevices) return;
      try {
        const available = (await devices.enumerateDevices()).filter(
          (device) => device.kind === "videoinput",
        );
        if (disposed) return;
        setCameras(available);
        if (
          selectedDeviceId &&
          !available.some((device) => device.deviceId === selectedDeviceId)
        ) {
          setSelectedDeviceId(null);
        }
      } catch {
        if (!disposed) setCameras([]);
      }
    }

    async function startCamera() {
      setStarting(true);
      setVideoReady(false);
      setErrorKind(null);
      if (!devices?.getUserMedia) {
        setErrorKind("unavailable");
        setStarting(false);
        return;
      }

      try {
        stream = await devices.getUserMedia({
          audio: false,
          video: selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId } }
            : { facingMode: { ideal: "environment" } },
        });
        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        activeStreamRef.current = stream;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        await refreshCameras();
      } catch (error) {
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
          if (activeStreamRef.current === stream) activeStreamRef.current = null;
          if (video?.srcObject === stream) video.srcObject = null;
          stream = null;
        }
        if (!disposed) {
          setErrorKind(getCameraErrorKind(error));
          setCameras([]);
        }
      } finally {
        if (!disposed) setStarting(false);
      }
    }

    void startCamera();
    devices?.addEventListener?.("devicechange", refreshCameras);

    return () => {
      disposed = true;
      devices?.removeEventListener?.("devicechange", refreshCameras);
      if (stream) stream.getTracks().forEach((track) => track.stop());
      if (activeStreamRef.current === stream) activeStreamRef.current = null;
      if (video?.srcObject === stream) {
        video.srcObject = null;
      }
    };
  }, [selectedDeviceId]);

  function switchCamera() {
    const currentId = activeStreamRef.current
      ?.getVideoTracks()[0]
      ?.getSettings().deviceId;
    const currentIndex = cameras.findIndex((camera) => camera.deviceId === currentId);
    const next = cameras[(currentIndex + 1 + cameras.length) % cameras.length];
    if (next) setSelectedDeviceId(next.deviceId);
  }

  async function capturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setErrorKind("capture");
      return;
    }

    setCapturing(true);
    setErrorKind(null);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D unavailable");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) resolve(result);
            else reject(new Error("Camera frame capture failed"));
          },
          "image/jpeg",
          0.94,
        );
      });
      onCapture(new File([blob], "camera-capture.jpg", { type: "image/jpeg" }));
    } catch {
      setErrorKind("capture");
    } finally {
      setCapturing(false);
    }
  }

  const errorMessage =
    errorKind === "permission"
      ? t.common.photoCameraPermission
      : errorKind === "unavailable"
        ? t.common.photoCameraUnavailable
        : errorKind === "busy"
          ? t.common.photoCameraBusy
            : errorKind === "capture"
              ? t.common.photoCameraCaptureError
          : errorKind
            ? t.common.photoCameraError
            : null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={t.common.photoCameraTitle}
        className="w-full max-w-xl space-y-3 rounded-xl bg-white p-4 shadow-xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            {t.common.photoCameraTitle}
          </h2>
          {cameras.length > 1 ? (
            <button
              type="button"
              onClick={switchCamera}
              disabled={starting || capturing}
              className="min-h-10 rounded-lg border border-[var(--erp-border)] px-3 text-sm text-slate-700 disabled:opacity-60"
            >
              {t.common.photoCameraSwitch}
            </button>
          ) : null}
        </div>
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          onLoadedMetadata={() => setVideoReady(true)}
          className="max-h-[65vh] min-h-48 w-full rounded-lg bg-slate-950 object-contain"
          aria-label={t.common.photoCameraTitle}
        />
        {starting ? (
          <p role="status" className="text-sm text-slate-500">
            {t.common.photoCameraStarting}
          </p>
        ) : null}
        {errorMessage ? (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onUseDevicePicker}
            disabled={capturing}
            className="min-h-10 rounded-lg border border-[var(--erp-border)] px-3 text-sm text-slate-700 disabled:opacity-60"
          >
            {t.common.photoCameraPicker}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={capturing}
            className="min-h-10 rounded-lg border border-[var(--erp-border)] px-3 text-sm text-slate-700 disabled:opacity-60"
          >
            {t.common.photoCropCancel}
          </button>
          <button
            type="button"
            onClick={() => void capturePhoto()}
            disabled={starting || !videoReady || capturing || Boolean(errorKind && errorKind !== "capture")}
            className="min-h-10 rounded-lg bg-[var(--erp-primary)] px-3 text-sm font-medium text-white disabled:opacity-60"
          >
            {capturing ? t.common.photoCameraStarting : t.common.photoCameraCapture}
          </button>
        </div>
      </section>
    </div>
  );
}
