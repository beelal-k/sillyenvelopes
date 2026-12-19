import "server-only";
import { nanoid } from "nanoid";
import { AUDIO_TYPES, MAX_AUDIO_BYTES, MAX_IMAGE_BYTES, cardPagesOf, cardSizeFor, objectName } from "./cards";
import { DEFAULT_CARD_PAGES, isCardPages, isEnvelopeStyle, surfacesFor, type Surface } from "./templates";
import { normalizeSeal } from "./seal";
import { normalizeBackground } from "./background";
import type { AssetMap, DesignFields } from "./store";

/** Background images are lossy WebP, so they stay small. */
export const MAX_BG_BYTES = 12 * 1024 * 1024;

/**
 * What the admin form sends when creating or editing a card.
 * Anything not uploaded again is "kept" from the base design (the card being
 * edited, or the preset/card a new one starts from).
 */
export interface DesignBody {
  title?: unknown;
  envelopeStyle?: unknown;
  pages?: unknown;
  seal?: unknown;
  audioVolume?: unknown;
  /** new uploads: {surface, variant: "2048"|"1024"} or {variant: "og"} */
  files?: unknown;
  /** surfaces taken from the base design as they are */
  keep?: unknown;
  /** null = no music; {keep:true}; or a new upload {contentType, bytes, name} */
  audio?: unknown;
  /** null; {kind:"colors",from,to}; {kind:"image",keep:true}; {kind:"image",bytes,color} */
  background?: unknown;
}

export interface Plan {
  next: DesignFields;
  /** [from, to] object copies, done on the server */
  copies: [string, string][];
  /** objects the browser must upload: key is what the form calls the blob */
  uploads: { key: string; path: string }[];
}

const tag = () => nanoid(8).replace(/[^A-Za-z0-9]/g, "x");
const base = (p: string) => p.slice(p.lastIndexOf("/") + 1);

/**
 * Work out the next design, plus which files to copy or upload.
 * `folder` is where the result's files live. `versioned` gives new uploads
 * fresh names (edits: public files are cached for a year, so never overwrite).
 */
export function planDesign(body: DesignBody, from: DesignFields | null, folder: string, versioned: boolean): Plan | { error: string } {
  const style = body.envelopeStyle;
  if (!isEnvelopeStyle(style)) return { error: "Unknown envelope style" };
  const pages = isCardPages(body.pages) ? body.pages : DEFAULT_CARD_PAGES;
  const surfaces = surfacesFor(pages);
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
  const v = versioned ? `-${tag()}` : "";
  const copies: [string, string][] = [];
  const uploads: { key: string; path: string }[] = [];
  /** keep a file from the base: same path if it's already in this folder, else copy it in */
  const take = (src: string, name: string) => {
    if (src.startsWith(`${folder}/`)) return src;
    const dst = `${folder}/${name}`;
    copies.push([src, dst]);
    return dst;
  };

  // ---- artwork
  const keep = new Set(Array.isArray(body.keep) ? (body.keep as unknown[]).filter((k): k is Surface => typeof k === "string") : []);
  const sameStyle = from && from.envelope_style === style;
  const assets: AssetMap = {};
  const want = new Set<string>();
  for (const s of surfaces) {
    if (keep.has(s)) {
      const a = from?.assets[s];
      if (!a || !sameStyle) return { error: `Can't keep the ${s.replace(/_/g, " ")} from before: upload it again` };
      assets[s] = { "2048": take(a["2048"], objectName(s, "2048")), "1024": take(a["1024"], objectName(s, "1024")) };
    } else {
      want.add(`${s}@2048`).add(`${s}@1024`);
      assets[s] = { "2048": `${folder}/${objectName(s, "2048", v)}`, "1024": `${folder}/${objectName(s, "1024", v)}` };
    }
  }
  if (keep.has("envelope_front")) {
    if (!from?.assets.og) return { error: "Can't keep the envelope front from before: upload it again" };
    assets.og = take(from.assets.og, "og.jpg");
  } else {
    want.add("og");
    assets.og = `${folder}/og${v}.jpg`;
  }
  const files = Array.isArray(body.files) ? (body.files as { surface?: string; variant?: string; contentType?: string; bytes?: number }[]) : [];
  for (const f of files) {
    const key = f.variant === "og" ? "og" : `${f.surface}@${f.variant}`;
    if (!want.has(key)) return { error: `Unexpected file ${key}` };
    const type = key === "og" ? "image/jpeg" : "image/webp";
    if (f.contentType !== type) return { error: `${key} must be ${type}` };
    if (!(typeof f.bytes === "number" && f.bytes > 0 && f.bytes <= MAX_IMAGE_BYTES)) return { error: `${key} is too large` };
    want.delete(key);
    const [s, variant] = key.split("@") as [Surface, "2048" | "1024"];
    uploads.push({ key, path: key === "og" ? assets.og : assets[s]![variant] });
  }
  if (want.size) return { error: `Missing files: ${[...want].join(", ")}` };

  // ---- music
  let audio_path: string | null = null;
  let audio_name: string | null = null;
  const a = body.audio as { keep?: boolean; contentType?: string; bytes?: number; name?: string } | null | undefined;
  if (a?.keep) {
    if (!from?.audio_path) return { error: "There's no song to keep" };
    audio_path = take(from.audio_path, base(from.audio_path));
    audio_name = from.audio_name ?? null;
  } else if (a) {
    const ext = (a.contentType && AUDIO_TYPES[a.contentType]) || null;
    if (!ext) return { error: "Music must be an mp3 or m4a/AAC file" };
    if (!(a.bytes && a.bytes > 0 && a.bytes <= MAX_AUDIO_BYTES)) return { error: "Music must be 15 MB or smaller" };
    audio_path = `${folder}/audio${v}.${ext}`;
    audio_name = typeof a.name === "string" ? a.name.slice(0, 120) : null;
    uploads.push({ key: "audio", path: audio_path });
  }
  const audio_volume = typeof body.audioVolume === "number" ? Math.min(1, Math.max(0, body.audioVolume)) : 0.7;

  // ---- background
  let background: DesignFields["background"] = null;
  const b = body.background as { kind?: string; keep?: boolean; bytes?: number; color?: string } | null | undefined;
  if (b?.kind === "image" && b.keep) {
    const cur = from?.background;
    if (cur?.kind !== "image") return { error: "There's no background picture to keep" };
    background = { ...cur, path: take(cur.path, `bg-${tag()}.webp`) };
  } else if (b?.kind === "image") {
    if (!(typeof b.bytes === "number" && b.bytes > 0 && b.bytes <= MAX_BG_BYTES)) return { error: "The background picture is too large" };
    const path = `${folder}/bg-${tag()}.webp`;
    background = normalizeBackground({ kind: "image", path, color: b.color }, folder);
    uploads.push({ key: "background", path });
  } else if (b) {
    background = normalizeBackground(b);
    if (!background) return { error: "That background doesn't look right" };
  }

  return {
    next: {
      title: title || null,
      envelope_style: style,
      card_size: cardSizeFor(style)!,
      card_pages: pages,
      assets,
      audio_path,
      audio_name,
      audio_volume,
      seal: normalizeSeal(body.seal),
      background,
    },
    copies,
    uploads,
  };
}

/** Every file a design points at. */
export function designPaths(d: DesignFields): string[] {
  const out: string[] = [];
  for (const s of surfacesFor(cardPagesOf(d))) {
    const a = d.assets[s];
    if (a) out.push(a["2048"], a["1024"]);
  }
  if (d.assets.og) out.push(d.assets.og);
  if (d.audio_path) out.push(d.audio_path);
  if (d.background?.kind === "image") out.push(d.background.path);
  return out;
}

/** Copy a whole design into another folder (used for "save as preset"). */
export function cloneDesign(d: DesignFields, folder: string): { next: DesignFields; copies: [string, string][] } {
  const copies: [string, string][] = [];
  const mv = (p: string) => {
    const dst = `${folder}/${base(p)}`;
    copies.push([p, dst]);
    return dst;
  };
  const assets: AssetMap = {};
  for (const s of surfacesFor(cardPagesOf(d))) {
    const a = d.assets[s];
    if (a) assets[s] = { "2048": mv(a["2048"]), "1024": mv(a["1024"]) };
  }
  if (d.assets.og) assets.og = mv(d.assets.og);
  return {
    next: {
      title: d.title,
      envelope_style: d.envelope_style,
      card_size: d.card_size,
      card_pages: cardPagesOf(d),
      assets,
      audio_path: d.audio_path ? mv(d.audio_path) : null,
      audio_name: d.audio_name ?? null,
      audio_volume: d.audio_volume,
      seal: d.seal ?? null,
      background: d.background?.kind === "image" ? { ...d.background, path: mv(d.background.path) } : (d.background ?? null),
    },
    copies,
  };
}
