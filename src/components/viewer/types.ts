import type { CardPages, EnvelopeStyleId, Surface } from "@/lib/templates";
import type { SealConfig } from "@/lib/seal";
import type { ViewerBackground } from "@/lib/background";

/** Everything the viewer needs to render a card. */
export interface ViewerCard {
  title: string;
  style: EnvelopeStyleId;
  /** surface → URL, per tier (a 2-face card has no inside pages) */
  surfaces: Record<"2048" | "1024", Partial<Record<Surface, string>>>;
  /** 2 = flat card, 4 = folded card (default) */
  pages?: CardPages;
  audioUrl?: string | null;
  /** needed when audioUrl has no file extension (e.g. blob: URLs) */
  audioFormat?: "mp3" | "m4a";
  audioVolume?: number;
  /** when true, ignore tier logic (e.g. local template previews) */
  fixedTier?: boolean;
  /** wax seal on the flap; null/undefined = no seal */
  seal?: SealConfig | null;
  /** page background; null/undefined = the default gradient */
  background?: ViewerBackground | null;
}
