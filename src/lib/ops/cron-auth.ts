export function cronSecret(): string | null {
  return (
    process.env.AUTOMATION_CRON_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    null
  );
}

export function authorizeCronRequest(request: Request): boolean {
  const secret = cronSecret();
  if (!secret) return false;

  const headerSecret = request.headers.get("x-cron-secret")?.trim();
  if (headerSecret && headerSecret === secret) return true;

  const auth = request.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim() === secret;
  }

  return false;
}
