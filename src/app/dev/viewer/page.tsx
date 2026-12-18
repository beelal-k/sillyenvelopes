import { ViewerLazy } from "@/components/viewer/ViewerLazy";
import { isEnvelopeStyle } from "@/lib/templates";
import { templateCard } from "@/lib/templateCard";

export const metadata = { title: "Viewer preview", robots: { index: false } };

export default async function DevViewer({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const style = isEnvelopeStyle(sp.style) ? sp.style : "A7-euro-flap";
  return <ViewerLazy card={templateCard(style, sp.audio ?? null)} />;
}
