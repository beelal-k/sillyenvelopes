import type { EnvelopeStyleId, Surface } from "@/lib/templates";

/** Everything the viewer needs to render a card. */
export interface ViewerCard {
  title: string;
  style: EnvelopeStyleId;
  /** surface → URL, per tier */
  surfaces: Record<"2048" | "1024", Record<Surface, string>>;
  audioUrl?: string | null;
  audioVolume?: number;
  /** when true, ignore tier logic (e.g. local template previews) */
  fixedTier?: boolean;
}
