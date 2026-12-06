import { fetchViewUrl } from "@/lib/r2/upload-client";

/** Load an institution logo into a data URL for PDF embedding. */
export async function logoDataUrl(
  objectKey: string | null | undefined,
): Promise<string | null> {
  if (!objectKey) return null;
  try {
    const viewUrl = await fetchViewUrl(objectKey);
    const response = await fetch(viewUrl);
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}
