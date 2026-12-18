import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { AUDIO_TYPES, MAX_AUDIO_BYTES, MAX_IMAGE_BYTES, buildAssetMap, cardSizeFor, objectName } from "@/lib/cards";
import { insertCard, signUpload, updateCard } from "@/lib/store";
import { DEFAULT_CARD_PAGES, isCardPages, isEnvelopeStyle, surfacesFor } from "@/lib/templates";
import { newSlug } from "@/lib/slug";
import { normalizeSeal } from "@/lib/seal";

interface FileReq {
  surface?: string;
  variant: string;
  contentType: string;
  bytes: number;
}

export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: { title?: unknown; envelopeStyle?: unknown; files?: unknown; audio?: unknown; audioVolume?: unknown; seal?: unknown; pages?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const style = body.envelopeStyle;
  if (!isEnvelopeStyle(style)) return NextResponse.json({ error: "Unknown envelope style" }, { status: 400 });
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
  const files = Array.isArray(body.files) ? (body.files as FileReq[]) : [];
  const pages = isCardPages(body.pages) ? body.pages : DEFAULT_CARD_PAGES;
  const surfaces = surfacesFor(pages);

  // every surface needs a 2048 + 1024 lossless webp, plus the og.jpg preview
  const need = new Set<string>(["og"]);
  for (const s of surfaces) for (const v of ["2048", "1024"]) need.add(`${s}@${v}`);
  for (const f of files) {
    const key = f.variant === "og" ? "og" : `${f.surface}@${f.variant}`;
    if (!need.has(key)) return NextResponse.json({ error: `Unexpected file ${key}` }, { status: 400 });
    const want = key === "og" ? "image/jpeg" : "image/webp";
    if (f.contentType !== want) return NextResponse.json({ error: `${key} must be ${want}` }, { status: 400 });
    if (!(f.bytes > 0 && f.bytes <= MAX_IMAGE_BYTES)) return NextResponse.json({ error: `${key} is too large` }, { status: 400 });
    need.delete(key);
  }
  if (need.size) return NextResponse.json({ error: `Missing files: ${[...need].join(", ")}` }, { status: 400 });

  let audioExt: string | null = null;
  if (body.audio) {
    const a = body.audio as { contentType?: string; bytes?: number };
    audioExt = (a.contentType && AUDIO_TYPES[a.contentType]) || null;
    if (!audioExt) return NextResponse.json({ error: "Music must be an mp3 or m4a/AAC file" }, { status: 400 });
    if (!(a.bytes && a.bytes > 0 && a.bytes <= MAX_AUDIO_BYTES)) return NextResponse.json({ error: "Music must be 15 MB or smaller" }, { status: 400 });
  }
  const audioVolume = typeof body.audioVolume === "number" ? Math.min(1, Math.max(0, body.audioVolume)) : 0.7;

  const row = await insertCard({
    slug: newSlug(),
    title: title || null,
    envelope_style: style,
    card_size: cardSizeFor(style)!,
    assets: {},
    audio_path: null,
    audio_volume: audioVolume,
    seal: normalizeSeal(body.seal),
    card_pages: pages,
  });
  const id = row.id;
  const assets = buildAssetMap(id, pages);
  const audioPath = audioExt ? `${id}/audio.${audioExt}` : null;
  await updateCard(id, { assets, audio_path: audioPath });

  const targets: { key: string; path: string }[] = [{ key: "og", path: `${id}/og.jpg` }];
  for (const s of surfaces) {
    for (const v of ["2048", "1024"] as const) targets.push({ key: `${s}@${v}`, path: `${id}/${objectName(s, v)}` });
  }
  if (audioPath) targets.push({ key: "audio", path: audioPath });

  const uploads = await Promise.all(targets.map(async (t) => ({ key: t.key, ...(await signUpload(t.path)) })));
  return NextResponse.json({ id, slug: row.slug, uploads });
}
