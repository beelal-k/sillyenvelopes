import "server-only";

export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") || "",
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  adminPassword: process.env.ADMIN_PASSWORD || "",
  sessionSecret: process.env.SESSION_SECRET || "",
  cronSecret: process.env.CRON_SECRET || "",
  siteUrl: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, ""),
  isProd: process.env.NODE_ENV === "production",
};

/** Supabase configured? Otherwise we fall back to a local on-disk store (dev only). */
export const hasSupabase = () => !!(env.supabaseUrl && env.serviceRoleKey);

export function sessionKey(): Uint8Array {
  const s = env.sessionSecret || (env.isProd ? "" : "dev-only-session-secret-change-me-please-0123456789");
  if (s.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode(s);
}
