import { uploadEntityImage } from "@/lib/r2/upload-client";
import { updateEmployeePhoto } from "./api";

export class PendingEmployeePhotoError extends Error {
  constructor(
    readonly objectKey: string | null,
    cause: unknown,
  ) {
    super("Could not attach the pending employee photo", { cause });
  }
}

export async function attachPendingEmployeePhoto(
  employeeId: string,
  file: File,
  existingKey: string | null,
): Promise<void> {
  let key = existingKey;
  try {
    key ??= await uploadEntityImage({
      file,
      prefix: "employees",
      entityId: employeeId,
      filename: `passport-${Date.now()}.webp`,
      preset: "passport",
    });
    await updateEmployeePhoto(employeeId, key);
  } catch (error) {
    throw new PendingEmployeePhotoError(key, error);
  }
}
