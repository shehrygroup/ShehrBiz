import { describe, expect, it } from "vitest";
import {
  clampPhotoCropOffset,
  getPhotoCropAspectRatio,
  getPhotoCropCoverScale,
  getPhotoCropOutputSize,
  getPhotoCropTargetSize,
  getPhotoCropSourceRect,
} from "./photo-crop";

describe("photo crop measurements", () => {
  it("calculates pixel output dimensions without exceeding the maximum edge", () => {
    expect(getPhotoCropOutputSize(1, 500)).toEqual({ width: 500, height: 500 });
    expect(getPhotoCropOutputSize(4 / 3, 1200)).toEqual({ width: 1200, height: 900 });
    expect(getPhotoCropOutputSize(0.5, 1200)).toEqual({ width: 600, height: 1200 });
    expect(getPhotoCropOutputSize(35 / 45, 400, { width: 350, height: 450 })).toEqual({
      width: 311,
      height: 400,
    });
    expect(getPhotoCropOutputSize(35 / 45, 1200, { width: 350, height: 450 })).toEqual({
      width: 350,
      height: 450,
    });
  });

  it("resolves target profiles and rejects invalid custom dimensions", () => {
    expect(getPhotoCropAspectRatio("passport", null, { width: 1000, height: 1000 })).toBe(35 / 45);
    expect(getPhotoCropAspectRatio("idCard", null, { width: 1000, height: 1000 })).toBe(85.6 / 54);
    expect(getPhotoCropAspectRatio("vehicle", null, { width: 1000, height: 1000 })).toBe(4 / 3);
    expect(getPhotoCropAspectRatio("document", { width: 1600, height: 1200 }, { width: 0, height: 0 })).toBe(4 / 3);
    expect(getPhotoCropAspectRatio("custom", null, { width: 1200, height: 800 })).toBe(1.5);
    expect(getPhotoCropAspectRatio("custom", null, { width: 0, height: 800 })).toBeNull();
    expect(getPhotoCropTargetSize("custom", { width: 1200, height: 800 })).toEqual({
      width: 1200,
      height: 800,
    });
    expect(getPhotoCropTargetSize("custom", { width: 0, height: 800 })).toBeNull();
  });

  it("fits the image to cover the crop frame and clamps panning to its edges", () => {
    const scale = getPhotoCropCoverScale(4000, 3000, 320, 240);
    expect(scale).toBe(0.08);
    expect(
      clampPhotoCropOffset({ x: 90, y: -900 }, 320, 240, 400, 300),
    ).toEqual({ x: 0, y: -60 });
  });

  it("maps the measured viewport to a source-image crop rectangle", () => {
    expect(
      getPhotoCropSourceRect({ x: -160, y: -120 }, 320, 240, 2, 1000, 1000),
    ).toEqual({ x: 80, y: 60, width: 160, height: 120 });
  });

  it("rejects invalid measurement values", () => {
    expect(() => getPhotoCropOutputSize(0, 500)).toThrow(RangeError);
    expect(() => getPhotoCropCoverScale(0, 100, 100, 100)).toThrow(RangeError);
  });
});
