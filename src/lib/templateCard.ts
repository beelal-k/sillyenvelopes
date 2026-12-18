import { SURFACES, templateFileName, type EnvelopeStyleId, type Surface } from "./templates";
import type { ViewerCard } from "@/components/viewer/types";
import type { SealConfig } from "./seal";

/** A viewer card whose artwork is the template PNGs themselves (dev / demo). */
export function templateCard(style: EnvelopeStyleId, audioUrl?: string | null, seal?: SealConfig | null): ViewerCard {
  const urls = Object.fromEntries(SURFACES.map((s) => [s, `/templates/${style}/${templateFileName(s)}`])) as Record<Surface, string>;
  return { title: "Template preview", style, surfaces: { "2048": urls, "1024": urls }, audioUrl: audioUrl ?? null, fixedTier: true, seal: seal ?? null };
}
