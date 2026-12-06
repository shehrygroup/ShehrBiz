import {
  compressToWebp,
  getWebpPreset,
  type WebpPreset,
} from "@/lib/image/webp-compress";
import type { R2ObjectPrefix } from "@/lib/r2/types";
import { buildObjectKey } from "@/lib/r2/types";

function alreadyCompressed(file: Blob, preset: WebpPreset): boolean {
  if (file.type !== "image/webp") return false;
  if ((file as File & { __sehryCompressed?: boolean }).__sehryCompressed) {
    return true;
  }
  return file.size > 0 && file.size <= getWebpPreset(preset).maxBytes;
}

async function requestUploadUrl(
  objectKey: string,
  contentType: string,
  contentLength: number,
) {
  const response = await fetch("/api/r2/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ objectKey, contentType, contentLength }),
  });
  const payload = (await response.json()) as {
    uploadUrl?: string;
    objectKey?: string;
    error?: string;
  };
  if (!response.ok || !payload.uploadUrl || !payload.objectKey) {
    throw new Error(payload.error || "Upload URL failed");
  }
  return payload as { uploadUrl: string; objectKey: string };
}

export async function deleteR2Object(objectKey: string): Promise<void> {
  const response = await fetch("/api/r2/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ objectKey }),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || "Delete failed");
  }
}

export async function uploadEntityImage(options: {
  file: Blob;
  prefix: R2ObjectPrefix;
  entityId: string;
  filename?: string;
  preset?: WebpPreset;
}): Promise<string> {
  const preset = options.preset ?? "passport";
  const blob = alreadyCompressed(options.file, preset)
    ? options.file
    : await compressToWebp(options.file, preset);
  const filename = options.filename ?? `photo-${Date.now()}.webp`;
  const objectKey = buildObjectKey(options.prefix, options.entityId, filename);
  const { uploadUrl } = await requestUploadUrl(
    objectKey,
    "image/webp",
    blob.size,
  );

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/webp" },
    body: blob,
  });
  if (!put.ok) throw new Error("R2 PUT failed");

  return objectKey;
}

export async function fetchViewUrl(objectKey: string): Promise<string> {
  const response = await fetch("/api/r2/view", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ objectKey }),
  });
  const payload = (await response.json()) as { viewUrl?: string; error?: string };
  if (!response.ok || !payload.viewUrl) {
    throw new Error(payload.error || "View URL failed");
  }
  return payload.viewUrl;
}
