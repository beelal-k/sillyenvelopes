import Link from "next/link";
import { notFound } from "next/navigation";
import { CardForm } from "@/components/admin/CardForm";
import { getCardById } from "@/lib/store";
import { toFormSource } from "@/lib/formSource";
import { env } from "@/lib/env";

export const metadata = { title: "Edit card · Silly Envelopes" };

export default async function EditCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await getCardById(id);
  if (!card || card.status !== "ready") notFound();
  const url = `${env.siteUrl}/c/${card.slug}`;
  const source = toFormSource("edit", card.id, card.title || "Untitled card", card, url);
  if (!source) notFound();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/admin" className="font-hand text-xl text-ink-soft hover:text-ink">
          ← back to my envelopes
        </Link>
        <h1 className="font-display text-4xl font-bold">
          Edit <span className="squiggle-underline">{source.label}</span>
        </h1>
        <p className="mt-1 max-w-2xl text-ink-soft">
          Change anything: the background, song, seal, even the artwork. The link stays the same, so people you&apos;ve already sent it to
          will see the new version.{" "}
          <a href={url} target="_blank" rel="noreferrer" className="underline decoration-wavy underline-offset-2">
            Open the live card ↗
          </a>
        </p>
      </div>
      <CardForm source={source} />
    </div>
  );
}
