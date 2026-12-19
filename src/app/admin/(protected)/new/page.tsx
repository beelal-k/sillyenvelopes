import Link from "next/link";
import { CardForm } from "@/components/admin/CardForm";
import { getCardById, getPreset, listPresets, publicUrl } from "@/lib/store";
import { toFormSource } from "@/lib/formSource";

export const metadata = { title: "New card · Silly Envelopes" };

type Props = { searchParams: Promise<{ from?: string }> };

export default async function NewCardPage({ searchParams }: Props) {
  const { from } = await searchParams;
  const [kind, id] = (from ?? "").split(":");
  let source = null;
  if (kind === "preset" && id) {
    const p = await getPreset(id);
    source = p && toFormSource("preset", p.id, p.name, p);
  } else if (kind === "card" && id) {
    const c = await getCardById(id);
    source = c && c.status === "ready" ? toFormSource("card", c.id, c.title || "Untitled card", c) : null;
  }
  const presets = source ? [] : await listPresets();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link href="/admin" className="font-hand text-xl text-ink-soft hover:text-ink">
          ← back to my envelopes
        </Link>
        <h1 className="font-display text-4xl font-bold">
          Make a <span className="squiggle-underline">new card</span>
        </h1>
        <p className="mt-1 max-w-2xl text-ink-soft">
          Pick an envelope, drop in your artwork (exported from the templates), add a song if you like, and you&apos;ll get a
          link to share. Everything stays lossless, pixel for pixel.
        </p>
      </div>

      {source && (
        <div className="card-paper flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="text-2xl">{source.kind === "preset" ? "⭐" : "⧉"}</span>
          <p className="min-w-0 flex-1">
            Starting from {source.kind === "preset" ? "preset" : "card"} <b>{source.label}</b>. Everything is filled in: change whatever
            you like (a different song, a new seal…) and you&apos;ll get a brand-new link. The original stays as it is.
          </p>
          <Link href="/admin/new" className="btn-sticker ghost small">
            Start blank instead
          </Link>
        </div>
      )}
      {from && !source && <p className="font-semibold text-tomato">Couldn&apos;t find that design, so here&apos;s a blank card.</p>}

      {presets.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="font-hand text-2xl text-ink-soft">start from a preset?</p>
          <div className="flex flex-wrap gap-3">
            {presets.map((p) => (
              <Link
                key={p.id}
                href={`/admin/new?from=preset:${p.id}`}
                className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-white py-1.5 pl-1.5 pr-4 font-bold shadow-[3px_3px_0_var(--color-ink)] transition hover:-translate-y-0.5"
              >
                {p.assets.envelope_front ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={publicUrl(p.assets.envelope_front["1024"])} alt="" className="h-9 w-12 rounded-lg bg-paper object-contain" />
                ) : (
                  <span className="text-xl">⭐</span>
                )}
                {p.name}
              </Link>
            ))}
          </div>
        </div>
      )}

      <CardForm key={from ?? "blank"} source={source ?? undefined} />
    </div>
  );
}
