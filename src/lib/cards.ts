import "server-only";
import { DEFAULT_CARD_PAGES, ENVELOPES, isCardPages, isEnvelopeStyle, surfacesFor, type CardPages, type Surface } from "./templates";
import { publicUrl, type AssetMap, type CardRow } from "./store";
import type { ViewerCard } from "@/components/viewer/types";
import { normalizeSeal } from "./seal";

export const VARIANTS = ["2048", "1024"] as const;
export type Variant = (typeof VARIANTS)[number] | "og" | "audio";

export const AUDIO_TYPES: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/aac": "m4a" };
export const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 50 * 1024 * 1024;

export function objectName(surface: Surface, variant: "2048" | "1024") {
  return `${surface}@${variant}.webp`;
}

/** Every object a finished card must have (audio is optional). */
export function requiredObjects(pages: CardPages = DEFAULT_CARD_PAGES): string[] {
  const out: string[] = ["og.jpg"];
  for (const s of surfacesFor(pages)) for (const v of VARIANTS) out.push(objectName(s, v));
  return out;
}

export const cardPagesOf = (row: { card_pages?: unknown }): CardPages => (isCardPages(row.card_pages) ? row.card_pages : DEFAULT_CARD_PAGES);

export function buildAssetMap(cardId: string, pages: CardPages = DEFAULT_CARD_PAGES): AssetMap {
  const a: AssetMap = { og: `${cardId}/og.jpg` };
  for (const s of surfacesFor(pages)) a[s] = { "2048": `${cardId}/${objectName(s, "2048")}`, "1024": `${cardId}/${objectName(s, "1024")}` };
  return a;
}

export function toViewerCard(row: CardRow): ViewerCard | null {
  if (!isEnvelopeStyle(row.envelope_style)) return null;
  const pages = cardPagesOf(row);
  const surfaces = { "2048": {}, "1024": {} } as ViewerCard["surfaces"];
  for (const s of surfacesFor(pages)) {
    const a = row.assets[s];
    if (!a) return null;
    surfaces["2048"][s] = publicUrl(a["2048"]);
    surfaces["1024"][s] = publicUrl(a["1024"]);
  }
  return {
    title: row.title || "",
    style: row.envelope_style,
    surfaces,
    pages,
    audioUrl: row.audio_path ? publicUrl(row.audio_path) : null,
    audioVolume: row.audio_volume ?? 0.7,
    seal: normalizeSeal(row.seal),
  };
}

export function cardSizeFor(style: string) {
  return isEnvelopeStyle(style) ? ENVELOPES[style].card : null;
}
