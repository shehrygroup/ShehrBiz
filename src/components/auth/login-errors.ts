export type LoginError =
  | "invalid"
  | "inactive"
  | "emailNotConfirmed"
  | "network"
  | "profile";

export function classifyAuthError(error: {
  message?: string;
  code?: string;
}): LoginError {
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "emailNotConfirmed";
  }
  if (
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("fetch") ||
    message.includes("load failed")
  ) {
    return "network";
  }
  return "invalid";
}
