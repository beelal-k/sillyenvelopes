import "server-only";
import type { FormSource } from "@/components/admin/formSource";
import { cardPagesOf, toViewerBackground } from "./cards";
import { normalizeSeal } from "./seal";
import { publicUrl, type DesignFields } from "./store";
import { isEnvelopeStyle, surfacesFor } from "./templates";

export function toFormSource(kind: FormSource["kind"], id: string, label: string, d: DesignFields, url?: string): FormSource | null {
  if (!isEnvelopeStyle(d.envelope_style)) return null;
  const pages = cardPagesOf(d);
  const surfaces: FormSource["surfaces"] = {};
  for (const s of surfacesFor(pages)) {
    const a = d.assets[s];
    if (a) surfaces[s] = { full: publicUrl(a["2048"]), half: publicUrl(a["1024"]) };
  }
  return {
    kind,
    id,
    label,
    url,
    title: d.title ?? "",
    style: d.envelope_style,
    pages,
    seal: normalizeSeal(d.seal),
    volume: d.audio_volume ?? 0.7,
    surfaces,
    audio: d.audio_path
      ? { url: publicUrl(d.audio_path), name: d.audio_name || "the current song", ext: d.audio_path.endsWith(".m4a") ? "m4a" : "mp3" }
      : null,
    background: toViewerBackground(d),
  };
}
