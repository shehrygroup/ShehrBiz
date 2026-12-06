export type WebpPreset = "passport" | "document";

export type WebpPresetOptions = {
  maxEdge: number;
  maxBytes: number;
  /** Starting encode quality (0–1). */
  qualityStart: number;
  /** Floor quality before shrinking dimensions further. */
  qualityMin: number;
};

export type CompressResult = {
  blob: Blob;
  quality: number;
  width: number;
  height: number;
  bytes: number;
};

const PRESETS: Record<WebpPreset, WebpPresetOptions> = {
  // Passport / shop / vehicle card photos — ERP: <60KB, max ~500px
  passport: {
    maxEdge: 500,
    maxBytes: 60 * 1024,
    qualityStart: 0.88,
    qualityMin: 0.55,
  },
  // Iqama / Baladiya / docs / receipts / logo — ERP: <150KB, max ~1200px
  document: {
    maxEdge: 1200,
    maxBytes: 150 * 1024,
    qualityStart: 0.86,
    qualityMin: 0.5,
  },
};

export function getWebpPreset(preset: WebpPreset): WebpPresetOptions {
  return PRESETS[preset];
}

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // Fall through to HTMLImageElement for codecs Bitmap cannot decode.
    }
  }
  return loadImage(file);
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image"));
    };
    img.src = url;
  });
}

function sourceSize(source: ImageBitmap | HTMLImageElement): {
  width: number;
  height: number;
} {
  return { width: source.width, height: source.height };
}

function drawScaled(
  source: ImageBitmap | HTMLImageElement,
  maxEdge: number,
): HTMLCanvasElement {
  const { width: srcW, height: srcH } = sourceSize(source);
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

async function canvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("WebP encode failed"));
          return;
        }
        if (blob.type && blob.type !== "image/webp") {
          reject(new Error("WebP encoding is unavailable"));
          return;
        }
        // Some engines omit type on toBlob success — still treat as WebP.
        resolve(blob.type ? blob : new Blob([blob], { type: "image/webp" }));
      },
      "image/webp",
      quality,
    );
  });
}

/**
 * Client-side WebP compressor with quality stepping.
 * passport ≤500px / <60KB; document ≤1200px / <150KB.
 * If still over budget at qualityMin, shrinks the longest edge and retries.
 */
export async function compressToWebpDetailed(
  file: Blob,
  preset: WebpPreset = "document",
): Promise<CompressResult> {
  const options = PRESETS[preset];
  const source = await loadBitmap(file);

  try {
    let maxEdge = options.maxEdge;
    let quality = options.qualityStart;
    let canvas = drawScaled(source, maxEdge);
    let blob = await canvasToWebpBlob(canvas, quality);

    // Step quality down toward the floor while over maxBytes.
    while (blob.size > options.maxBytes && quality > options.qualityMin + 0.01) {
      quality = Math.max(options.qualityMin, quality - 0.06);
      blob = await canvasToWebpBlob(canvas, quality);
    }

    // Still too large: shrink dimensions and re-encode from a higher quality.
    let guard = 0;
    while (blob.size > options.maxBytes && maxEdge > 280 && guard < 8) {
      guard += 1;
      maxEdge = Math.round(maxEdge * 0.85);
      quality = Math.min(
        options.qualityStart,
        Math.max(options.qualityMin + 0.1, quality + 0.08),
      );
      canvas = drawScaled(source, maxEdge);
      blob = await canvasToWebpBlob(canvas, quality);
      while (blob.size > options.maxBytes && quality > options.qualityMin + 0.01) {
        quality = Math.max(options.qualityMin, quality - 0.06);
        blob = await canvasToWebpBlob(canvas, quality);
      }
    }

    if (blob.size > options.maxBytes) {
      throw new Error("Image cannot be compressed below the configured size limit");
    }

    return {
      blob: blob.type === "image/webp" ? blob : new Blob([blob], { type: "image/webp" }),
      quality: Math.round(quality * 100) / 100,
      width: canvas.width,
      height: canvas.height,
      bytes: blob.size,
    };
  } finally {
    if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) {
      source.close();
    }
  }
}

/** Client-side WebP compressor. Returns the encoded blob only. */
export async function compressToWebp(
  file: Blob,
  preset: WebpPreset = "document",
): Promise<Blob> {
  const result = await compressToWebpDetailed(file, preset);
  return result.blob;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
