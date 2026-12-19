import type { CardPages, EnvelopeStyleId, Surface } from "@/lib/templates";
import type { SealConfig } from "@/lib/seal";
import type { ViewerBackground } from "@/lib/background";

/** A design the form starts from: a preset, another card, or the card being edited. */
export interface FormSource {
  kind: "preset" | "card" | "edit";
  id: string;
  /** preset name or card title, for the banner */
  label: string;
  /** the card's link (edit only) */
  url?: string;
  title: string;
  style: EnvelopeStyleId;
  pages: CardPages;
  seal: SealConfig | null;
  volume: number;
  surfaces: Partial<Record<Surface, { full: string; half: string }>>;
  audio: { url: string; name: string; ext: "mp3" | "m4a" } | null;
  background: ViewerBackground | null;
}
