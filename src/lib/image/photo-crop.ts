export type PhotoCropOffset = { x: number; y: number };

export type PhotoCropSourceRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PhotoCropProfile =
  | "profile"
  | "passport"
  | "idCard"
  | "document"
  | "receipt"
  | "handover"
  | "shop"
  | "vehicle"
  | "custom";

export type PhotoCropSize = { width: number; height: number };

export const PHOTO_CROP_PROFILES: Record<
  PhotoCropProfile,
  { aspectRatio: number | null; targetSize: PhotoCropSize | null }
> = {
  profile: { aspectRatio: 1, targetSize: { width: 500, height: 500 } },
  passport: { aspectRatio: 35 / 45, targetSize: { width: 350, height: 450 } },
  idCard: { aspectRatio: 85.6 / 54, targetSize: { width: 856, height: 540 } },
  document: { aspectRatio: null, targetSize: null },
  receipt: { aspectRatio: 3 / 4, targetSize: { width: 900, height: 1200 } },
  handover: { aspectRatio: 4 / 3, targetSize: { width: 1200, height: 900 } },
  shop: { aspectRatio: 4 / 3, targetSize: { width: 1200, height: 900 } },
  vehicle: { aspectRatio: 4 / 3, targetSize: { width: 1200, height: 900 } },
  custom: { aspectRatio: null, targetSize: null },
};

export function getPhotoCropAspectRatio(
  profile: PhotoCropProfile,
  naturalSize: PhotoCropSize | null,
  customSize: PhotoCropSize,
): number | null {
  const configuredRatio = PHOTO_CROP_PROFILES[profile].aspectRatio;
  if (configuredRatio !== null) return configuredRatio;

  if (profile === "custom") {
    if (
      !Number.isFinite(customSize.width) ||
      !Number.isFinite(customSize.height) ||
      customSize.width <= 0 ||
      customSize.height <= 0
    ) {
      return null;
    }
    return customSize.width / customSize.height;
  }

  if (!naturalSize || naturalSize.width <= 0 || naturalSize.height <= 0) {
    return null;
  }
  return naturalSize.width / naturalSize.height;
}

export function getPhotoCropTargetSize(
  profile: PhotoCropProfile,
  customSize: PhotoCropSize,
): PhotoCropSize | null {
  if (profile !== "custom") return PHOTO_CROP_PROFILES[profile].targetSize;
  if (
    !Number.isFinite(customSize.width) ||
    !Number.isFinite(customSize.height) ||
    customSize.width <= 0 ||
    customSize.height <= 0
  ) {
    return null;
  }
  return customSize;
}

function assertPositive(...values: number[]) {
  if (values.some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new RangeError("Crop dimensions and scale must be positive finite numbers.");
  }
}

export function getPhotoCropOutputSize(
  aspectRatio: number,
  maxEdge: number,
  targetSize?: PhotoCropSize | null,
): { width: number; height: number } {
  assertPositive(aspectRatio, maxEdge);
  if (targetSize) {
    assertPositive(targetSize.width, targetSize.height);
    const scale = Math.min(
      1,
      maxEdge / Math.max(targetSize.width, targetSize.height),
    );
    return {
      width: Math.max(1, Math.round(targetSize.width * scale)),
      height: Math.max(1, Math.round(targetSize.height * scale)),
    };
  }
  return aspectRatio >= 1
    ? { width: maxEdge, height: Math.max(1, Math.round(maxEdge / aspectRatio)) }
    : { width: Math.max(1, Math.round(maxEdge * aspectRatio)), height: maxEdge };
}

export function getPhotoCropCoverScale(
  sourceWidth: number,
  sourceHeight: number,
  frameWidth: number,
  frameHeight: number,
): number {
  assertPositive(sourceWidth, sourceHeight, frameWidth, frameHeight);
  return Math.max(frameWidth / sourceWidth, frameHeight / sourceHeight);
}

export function clampPhotoCropOffset(
  offset: PhotoCropOffset,
  frameWidth: number,
  frameHeight: number,
  imageWidth: number,
  imageHeight: number,
): PhotoCropOffset {
  assertPositive(frameWidth, frameHeight, imageWidth, imageHeight);
  return {
    x: Math.min(0, Math.max(frameWidth - imageWidth, offset.x)),
    y: Math.min(0, Math.max(frameHeight - imageHeight, offset.y)),
  };
}

export function getPhotoCropSourceRect(
  offset: PhotoCropOffset,
  frameWidth: number,
  frameHeight: number,
  scale: number,
  sourceWidth: number,
  sourceHeight: number,
): PhotoCropSourceRect {
  assertPositive(frameWidth, frameHeight, scale, sourceWidth, sourceHeight);
  const x = Math.max(0, Math.min(sourceWidth, -offset.x / scale));
  const y = Math.max(0, Math.min(sourceHeight, -offset.y / scale));
  return {
    x,
    y,
    width: Math.min(sourceWidth - x, frameWidth / scale),
    height: Math.min(sourceHeight - y, frameHeight / scale),
  };
}
