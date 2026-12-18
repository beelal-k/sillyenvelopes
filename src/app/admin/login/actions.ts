"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, passwordMatches } from "@/lib/session";
import { clearRateLimit, rateLimit } from "@/lib/rateLimit";
import { env } from "@/lib/env";

export async function login(_prev: { error?: string } | undefined, form: FormData): Promise<{ error?: string }> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "local";
  const key = `login:${ip}`;
  const rl = rateLimit(key, 5, 10 * 60 * 1000);
  if (!rl.ok) {
    const mins = Math.ceil(rl.retryAfterMs / 60000);
    return { error: `Too many tries! Have a cup of tea and try again in ${mins} min.` };
  }
  if (!env.adminPassword) return { error: "ADMIN_PASSWORD isn't set on the server yet." };
  const pw = String(form.get("password") ?? "");
  if (!passwordMatches(pw)) return { error: "Hmm, that's not the secret word." };
  clearRateLimit(key);
  await createSession();
  redirect("/admin");
}

export async function logout() {
  const { destroySession } = await import("@/lib/session");
  await destroySession();
  redirect("/admin/login");
}
