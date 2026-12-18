import { ViewerLazy } from "@/components/viewer/ViewerLazy";
import { isEnvelopeStyle } from "@/lib/templates";
import { templateCard } from "@/lib/templateCard";

export const metadata = { title: "Demo envelope", robots: { index: false } };

export default async function Demo({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const style = isEnvelopeStyle(sp.style) ? sp.style : "A7-pointed-flap";
  return <ViewerLazy card={templateCard(style)} />;
}
