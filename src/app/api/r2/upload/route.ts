import { NextResponse } from "next/server";
import {
  authorizeR2ObjectKey,
  loadR2Caller,
} from "@/lib/r2/authorize";
import { createUploadUrl } from "@/lib/r2/presign";
import { buildObjectKey, type R2ObjectPrefix } from "@/lib/r2/types";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_CONTENT_TYPES = new Set([
  "image/webp",
  "image/jpeg",
  "image/png",
]);

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await loadR2Caller(supabase, user.id);
    if (!profile) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await request.json()) as {
      prefix?: R2ObjectPrefix;
      entityId?: string;
      filename?: string;
      contentType?: string;
      objectKey?: string;
      contentLength?: number;
    };

    const objectKey =
      body.objectKey ||
      (body.prefix && body.entityId && body.filename
        ? buildObjectKey(body.prefix, body.entityId, body.filename)
        : null);

    if (!objectKey) {
      return NextResponse.json(
        { error: "objectKey or prefix/entityId/filename required" },
        { status: 400 },
      );
    }

    const contentType = body.contentType?.trim().toLowerCase() || "image/webp";
    if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
      return NextResponse.json({ error: "Unsupported content type" }, { status: 400 });
    }
    if (
      !Number.isInteger(body.contentLength) ||
      Number(body.contentLength) <= 0 ||
      Number(body.contentLength) > 150 * 1024
    ) {
      return NextResponse.json({ error: "Invalid content length" }, { status: 400 });
    }

    const authz = await authorizeR2ObjectKey(
      supabase,
      profile,
      objectKey,
      "upload",
    );
    if (!authz.ok) {
      return NextResponse.json({ error: authz.error }, { status: authz.status });
    }

    const result = await createUploadUrl(
      objectKey,
      contentType,
      Number(body.contentLength),
    );
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
