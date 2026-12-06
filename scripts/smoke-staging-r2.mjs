import { ListObjectsV2Command, S3Client } from "@aws-sdk/client-s3";

const accountId = process.env.R2_ACCOUNT_ID?.trim();
const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
const bucket = process.env.R2_BUCKET_NAME?.trim();
const endpoint =
  process.env.R2_ENDPOINT?.trim() ||
  (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");

if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
  console.error("Missing R2 env values");
  process.exit(1);
}

const client = new S3Client({
  region: "auto",
  endpoint,
  credentials: { accessKeyId, secretAccessKey },
});

const result = await client.send(
  new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 1 }),
);

console.log("R2 OK", {
  bucket,
  keyCount: result.KeyCount ?? 0,
  endpointHost: new URL(endpoint).host,
});
