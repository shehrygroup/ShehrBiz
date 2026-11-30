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
    code === "invalid_credentials" ||
    code === "invalid_grant" ||
    code === "user_not_found" ||
    message.includes("invalid login credentials")
  ) {
    return "invalid";
  }
  if (
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("fetch") ||
    message.includes("load failed") ||
    message.includes("timed out") ||
    message.includes("timeout")
  ) {
    return "network";
  }
  return "invalid";
}
