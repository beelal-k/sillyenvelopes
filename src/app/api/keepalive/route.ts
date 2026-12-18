import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { heartbeat } from "@/lib/store";

/** Daily Vercel Cron → keeps the Supabase Free project from pausing. */
export async function GET(req: NextRequest) {
  if (!env.cronSecret || req.headers.get("authorization") !== `Bearer ${env.cronSecret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  await heartbeat();
  return NextResponse.json({ ok: true, at: new Date().toISOString() });
}
