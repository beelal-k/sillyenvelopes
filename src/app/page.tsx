import Link from "next/link";
import { FlyingEnvelope } from "@/components/ui/FlyingEnvelope";
import { Doodles } from "@/components/ui/Doodles";
import { ENVELOPE_IDS, ENVELOPES } from "@/lib/templates";
import { EnvelopeIllustration } from "@/components/admin/StylePicker";

export default function Home() {
  return (
    <main className="relative min-h-dvh overflow-hidden px-6 py-14" style={{ background: "radial-gradient(120% 90% at 50% 10%, #fbf6ee 0%, #ecdfcd 100%)" }}>
      <Doodles />
      <div className="relative mx-auto flex max-w-3xl flex-col items-center gap-6 text-center">
        <FlyingEnvelope size={150} />
        <h1 className="font-display text-5xl font-bold leading-tight sm:text-6xl">
          Silly <span className="squiggle-underline">Envelopes</span>
        </h1>
        <p className="max-w-xl font-hand text-3xl text-ink-soft">
          Little 3D letters you can spin, peel and open, with a hand-painted card tucked inside.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/demo" className="btn-sticker tomato">
            Open a demo envelope ✉️
          </Link>
          <Link href="/admin" className="btn-sticker ghost">
            I&apos;m the artist →
          </Link>
        </div>
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {ENVELOPE_IDS.map((id, i) => (
            <li key={id}>
              <Link
                href={`/demo?style=${id}`}
                className="card-paper flex flex-col items-center gap-2 px-3 py-4 transition-transform hover:-translate-y-1 hover:rotate-1"
                style={{ transform: `rotate(${[-2, 1.5, -1, 2][i]}deg)` }}
              >
                <EnvelopeIllustration id={id} size={96} />
                <span className="font-display text-sm font-bold">{ENVELOPES[id].name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
