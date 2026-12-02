import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { getMissingR2EnvironmentVariables } from "@/lib/r2/config";
import { getR2Bucket, getR2Client } from "@/lib/r2/client";
import { createClient } from "@/lib/supabase/server";

const MAX_PAGES = 20;

type R2Usage =
  | { status: "available"; bytes: number; minimum: boolean }
  | { status: "not_configured"; missing: string[] }
  | { status: "unavailable" };

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role, is_active, deleted_at")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin" || !profile.is_active || profile.deleted_at) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { supabase };
}

async function databaseBytes(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<number | null> {
  const { data, error } = await supabase.rpc("admin_database_bytes");
  if (error || data === null || data === undefined) return null;
  const bytes = Number(data);
  return Number.isFinite(bytes) ? bytes : null;
}

async function r2Usage(): Promise<R2Usage> {
  const missing = getMissingR2EnvironmentVariables();
  if (missing.length > 0) {
    return { status: "not_configured", missing };
  }

  try {
    const client = getR2Client();
    const bucket = getR2Bucket();
    let bytes = 0;
    let token: string | undefined;
    let pages = 0;
    let minimum = false;

    while (pages < MAX_PAGES) {
      const page = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          ContinuationToken: token,
          MaxKeys: 1000,
        }),
      );
      for (const object of page.Contents ?? []) {
        bytes += object.Size ?? 0;
      }
      pages += 1;
      if (!page.IsTruncated) {
        minimum = false;
        break;
      }
      token = page.NextContinuationToken;
      minimum = true;
      if (!token) break;
    }

    return { status: "available", bytes, minimum };
  } catch (error) {
    console.error(
      "[admin/storage] R2 usage check failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    return { status: "unavailable" };
  }
}

export async function GET() {
  const gate = await requireAdmin();
  if ("error" in gate) return gate.error;

  const [database, files] = await Promise.all([
    databaseBytes(gate.supabase),
    r2Usage(),
  ]);

  return NextResponse.json({
    databaseBytes: database,
    databaseLimitBytes: 500 * 1024 * 1024,
    filesBytes: files.status === "available" ? files.bytes : null,
    filesMinimum: files.status === "available" ? files.minimum : false,
    filesLimitBytes: 10 * 1024 * 1024 * 1024,
    filesStatus: files.status,
    filesMissingConfig:
      files.status === "not_configured" ? files.missing : [],
  });
}
