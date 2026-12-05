import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  updatePhoto: vi.fn(),
}));
vi.mock("@/lib/r2/upload-client", () => ({ uploadEntityImage: mocks.upload }));
vi.mock("./api", () => ({ updateEmployeePhoto: mocks.updatePhoto }));

import { attachPendingEmployeePhoto, PendingEmployeePhotoError } from "./pending-employee-photo";

const file = new File(["photo"], "photo.webp", { type: "image/webp" });
const key = "employees/employee-1/passport.webp";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.upload.mockResolvedValue(key);
  mocks.updatePhoto.mockResolvedValue({});
});

describe("pending employee photo attachment", () => {
  it("uploads the compressed passport photo before attaching its key", async () => {
    await attachPendingEmployeePhoto("employee-1", file, null);
    expect(mocks.upload).toHaveBeenCalledWith(expect.objectContaining({
      file,
      prefix: "employees",
      entityId: "employee-1",
      preset: "passport",
    }));
    expect(mocks.updatePhoto).toHaveBeenCalledWith("employee-1", key);
    expect(mocks.upload.mock.invocationCallOrder[0]).toBeLessThan(mocks.updatePhoto.mock.invocationCallOrder[0]);
  });

  it("retains the uploaded key on a database failure so retry does not upload again", async () => {
    mocks.updatePhoto.mockRejectedValueOnce(new Error("database unavailable"));
    let failure: unknown;
    try {
      await attachPendingEmployeePhoto("employee-1", file, null);
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(PendingEmployeePhotoError);
    if (!(failure instanceof PendingEmployeePhotoError)) throw new Error("Expected photo error");
    expect(failure.objectKey).toBe(key);

    await attachPendingEmployeePhoto("employee-1", file, failure.objectKey);
    expect(mocks.upload).toHaveBeenCalledTimes(1);
    expect(mocks.updatePhoto).toHaveBeenCalledTimes(2);
  });

  it("surfaces upload failure without attempting a database update", async () => {
    mocks.upload.mockRejectedValueOnce(new Error("upload unavailable"));
    await expect(attachPendingEmployeePhoto("employee-1", file, null))
      .rejects.toMatchObject({ objectKey: null });
    expect(mocks.updatePhoto).not.toHaveBeenCalled();
  });
});
