export function getUserErrorMessage(error: unknown): string | null {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === "string" && error.trim()) return error.trim();

  if (error && typeof error === "object") {
    const message =
      "message" in error
        ? error.message
        : "error" in error
          ? error.error
          : null;
    if (typeof message === "string" && message.trim()) return message.trim();
  }

  return null;
}
