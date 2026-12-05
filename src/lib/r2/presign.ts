import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getR2Bucket, getR2Client } from "./client";

const DEFAULT_EXPIRES_IN = 60 * 5; // 5 minutes

export async function createUploadUrl(
  objectKey: string,
  contentType = "image/webp",
  contentLength?: number,
  expiresIn = DEFAULT_EXPIRES_IN,
) {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: getR2Bucket(),
    Key: objectKey,
    ContentType: contentType,
    ...(contentLength ? { ContentLength: contentLength } : {}),
  });
  const uploadUrl = await getSignedUrl(client, command, { expiresIn });
  return { uploadUrl, objectKey, expiresIn };
}

export async function createViewUrl(
  objectKey: string,
  expiresIn = DEFAULT_EXPIRES_IN,
) {
  const client = getR2Client();
  const command = new GetObjectCommand({
    Bucket: getR2Bucket(),
    Key: objectKey,
  });
  const viewUrl = await getSignedUrl(client, command, { expiresIn });
  return { viewUrl, objectKey, expiresIn };
}

export async function deleteObject(objectKey: string) {
  const client = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: getR2Bucket(),
      Key: objectKey,
    }),
  );
  return { deleted: true, objectKey };
}
