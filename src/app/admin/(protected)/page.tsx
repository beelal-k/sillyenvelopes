import Link from "next/link";
import { listCards, listPresets, publicUrl } from "@/lib/store";
import { toViewerBackground } from "@/lib/cards";
import { backgroundCss } from "@/lib/background";
import { PresetTile } from "@/components/admin/PresetTile";
import { ENVELOPES, isEnvelopeStyle } from "@/lib/templates";
import { env } from "@/lib/env";
import { CardTile } from "@/components/admin/CardTile";
import { FlyingEnvelope } from "@/components/ui/FlyingEnvelope";

export const metadata = { title: "Your envelopes · Silly Envelopes" };

export default async function AdminHome() {
  const [cards, presets] = await Promise.all([listCards(), listPresets()]);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold">Your envelopes</h1>
          <p className="font-hand text-2xl text-ink-soft">
            {cards.length ? `${cards.length} little letter${cards.length === 1 ? "" : "s"} out in the world` : "Nothing posted yet. Let's make one!"}
          </p>
        </div>
        <Link href="/admin/new" className="btn-sticker tomato">
          ＋ New card
        </Link>
      </div>

      {presets.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2 className="font-display text-2xl font-bold">⭐ Presets</h2>
            <span className="font-hand text-xl text-ink-soft">saved designs: tap one to make a new link from it</span>
          </div>
          <ul className="-mx-2 flex snap-x gap-5 overflow-x-auto px-2 pb-4 pt-2">
            {presets.map((p, i) => (
              <PresetTile
                key={p.id}
                index={i}
                id={p.id}
                name={p.name}
                styleName={isEnvelopeStyle(p.envelope_style) ? ENVELOPES[p.envelope_style].name : p.envelope_style}
                thumb={p.assets.envelope_front ? publicUrl(p.assets.envelope_front["1024"]) : null}
                bg={backgroundCss(toViewerBackground(p))}
                hasAudio={!!p.audio_path}
              />
            ))}
          </ul>
        </section>
      )}

      {cards.length === 0 ? (
        <div className="card-paper flex flex-col items-center gap-4 px-6 py-14 text-center">
          <FlyingEnvelope size={120} />
          <p className="font-display text-2xl font-bold">Your mailbox is empty</p>
          <p className="max-w-md text-ink-soft">
            Grab the templates, paint your artwork on top, then upload the PNGs here. You&apos;ll get a link to share.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <a className="btn-sticker ghost" href="/templates/envelope-templates.zip" download>
              ⬇ Download templates
            </a>
            <Link className="btn-sticker" href="/admin/new">
              Make my first card
            </Link>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c, i) => (
            <CardTile
              key={c.id}
              index={i}
              id={c.id}
              title={c.title || "Untitled card"}
              styleName={isEnvelopeStyle(c.envelope_style) ? ENVELOPES[c.envelope_style].name : c.envelope_style}
              createdAt={c.created_at}
              status={c.status}
              thumb={c.assets.envelope_front ? publicUrl(c.assets.envelope_front["1024"]) : null}
              link={`${env.siteUrl}/c/${c.slug}`}
              hasAudio={!!c.audio_path}
              bg={backgroundCss(toViewerBackground(c))}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
