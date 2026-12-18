import "server-only";

const trim = (s: string | undefined) => (s || "").trim().replace(/\/$/, "");

export const env = {
  r2AccountId: trim(process.env.R2_ACCOUNT_ID),
  r2AccessKeyId: trim(process.env.R2_ACCESS_KEY_ID),
  r2SecretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || "").trim(),
  r2Bucket: trim(process.env.R2_BUCKET) || "sillyenvelopes",
  /** Public base URL of the bucket: a custom domain (production) or the r2.dev URL (testing only). */
  r2PublicUrl: trim(process.env.R2_PUBLIC_URL),
  /** Optional override of the S3 endpoint (testing against an S3-compatible mock). */
  r2Endpoint: trim(process.env.R2_ENDPOINT),
  adminPassword: process.env.ADMIN_PASSWORD || "",
  sessionSecret: process.env.SESSION_SECRET || "",
  siteUrl: trim(process.env.NEXT_PUBLIC_SITE_URL) || "http://localhost:3000",
  isProd: process.env.NODE_ENV === "production",
};

export const r2Endpoint = () => env.r2Endpoint || `https://${env.r2AccountId}.r2.cloudflarestorage.com`;

/** R2 configured? Otherwise we fall back to a local on-disk store (dev only). */
export const hasR2 = () =>
  !!((env.r2AccountId || env.r2Endpoint) && env.r2AccessKeyId && env.r2SecretAccessKey && env.r2PublicUrl);

export function sessionKey(): Uint8Array {
  const s = env.sessionSecret || (env.isProd ? "" : "dev-only-session-secret-change-me-please-0123456789");
  if (s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode(s);
}
