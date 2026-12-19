import { ViewerLazy } from "@/components/viewer/ViewerLazy";
import { isEnvelopeStyle } from "@/lib/templates";
import { templateCard } from "@/lib/templateCard";
import { DEFAULT_SEAL, normalizeSeal } from "@/lib/seal";
import { BG_PRESETS } from "@/lib/background";

export const metadata = { title: "Demo envelope", robots: { index: false } };

export default async function Demo({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const style = isEnvelopeStyle(sp.style) ? sp.style : "A7-pointed-flap";
  // ?pages=2 for a flat card · ?seal=none | heart | initial … &letter=B &color=%23226699 &shimmer=1
  const seal =
    sp.seal === "none"
      ? null
      : normalizeSeal({ ...DEFAULT_SEAL, design: sp.seal ?? DEFAULT_SEAL.design, letter: sp.letter ?? DEFAULT_SEAL.letter, color: sp.color ?? DEFAULT_SEAL.color, metallic: sp.shimmer === "1" });
  // ?bg=mint (any background preset name)
  const p = BG_PRESETS.find((b) => b.name.toLowerCase().replace(/\s+/g, "-") === sp.bg);
  const card = templateCard(style, null, seal, sp.pages === "2" ? 2 : 4);
  return <ViewerLazy card={p ? { ...card, background: { kind: "colors", from: p.from, to: p.to } } : card} />;
}
