import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getReadyCardBySlug, publicUrl } from "@/lib/store";
import { toViewerCard } from "@/lib/cards";
import { DEFAULT_TITLE } from "@/lib/config";
import { ViewerLazy } from "@/components/viewer/ViewerLazy";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const card = await getReadyCardBySlug(slug);
  const robots = { index: false, follow: false };
  if (!card) return { title: "Envelope not found", robots };
  const title = card.title || DEFAULT_TITLE;
  const og = card.assets.og ? publicUrl(card.assets.og) : undefined;
  return {
    title,
    description: "Someone sent you a little envelope. Tap to open it ✨",
    robots,
    openGraph: {
      title,
      description: "Someone sent you a little envelope. Tap to open it ✨",
      type: "website",
      images: og ? [{ url: og, width: 1200, height: 630, type: "image/jpeg", alt: "An envelope" }] : undefined,
    },
    twitter: { card: "summary_large_image", title, images: og ? [og] : undefined },
  };
}

export default async function CardPage({ params }: Props) {
  const { slug } = await params;
  const row = await getReadyCardBySlug(slug);
  const card = row && toViewerCard(row);
  if (!card) notFound();
  return <ViewerLazy card={card} />;
}
