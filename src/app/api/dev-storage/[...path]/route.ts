import { NextResponse, type NextRequest } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { hasSupabase } from "@/lib/env";
import { checkLocalSig, safeLocalPath } from "@/lib/store";

/**
 * Local stand-in for Supabase Storage, used only when Supabase isn't configured
 * (local development). GET serves files; PUT accepts a signed upload.
 */
const TYPES: Record<string, string> = { ".webp": "image/webp", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".m4a": "audio/mp4" };

export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (hasSupabase()) return new NextResponse("Not found", { status: 404 });
  const rel = (await ctx.params).path.join("/");
  try {
    const file = safeLocalPath(rel);
    const buf = await fs.readFile(file);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "content-type": TYPES[path.extname(file)] ?? "application/octet-stream",
        "content-length": String(buf.length),
        "cache-control": "public, max-age=31536000, immutable",
        "accept-ranges": "bytes",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}

export async function PUT(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (hasSupabase()) return new NextResponse("Not found", { status: 404 });
  const rel = (await ctx.params).path.join("/");
  const exp = Number(req.nextUrl.searchParams.get("exp"));
  const sig = req.nextUrl.searchParams.get("sig") ?? "";
  if (!checkLocalSig(rel, exp, sig)) return NextResponse.json({ error: "Bad signature" }, { status: 403 });
  const file = safeLocalPath(rel);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, new Uint8Array(await req.arrayBuffer()));
  return NextResponse.json({ Key: rel });
}
