"use client";

import { useEffect, useState } from "react";
import { FlyingEnvelope } from "@/components/ui/FlyingEnvelope";
import { Doodles } from "@/components/ui/Doodles";
import type { ViewerCard } from "./types";

function isInAppBrowser() {
  const ua = navigator.userAgent || "";
  return /Instagram|FBAN|FBAV|WhatsApp|Line\/|Snapchat|TikTok|musical_ly/i.test(ua);
}

/** Shown when WebGL is unavailable (or keeps crashing): static images of the card. */
export function StaticFallback({ card, reason, background }: { card: ViewerCard; reason: string | null; background: string }) {
  const s = card.surfaces["1024"];
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isInAppBrowser()), []);
  return (
    <main className="relative min-h-dvh overflow-x-hidden px-5 py-10" style={{ background }}>
      <Doodles opacity={0.4} />
      <div className="relative mx-auto flex max-w-2xl flex-col items-center gap-6 text-center">
        <FlyingEnvelope size={96} sad={!!reason} />
        <h1 className="font-display text-3xl font-bold">{reason ? "Oh no, a paper jam!" : "You've got mail!"}</h1>
        <p className="font-hand text-2xl text-ink-soft">
          {reason ?? "This browser can't do the fancy 3D bit, so here's your card laid flat instead."}
        </p>
        {inApp && (
          <p className="card-paper px-4 py-3 text-sm">
            Tip: tap <b>⋯</b> and choose <b>Open in browser</b> for the full 3D envelope.
          </p>
        )}
        {!reason && (
          <div className="flex w-full flex-col items-center gap-6">
            {s.envelope_front && <Figure src={s.envelope_front} alt="The envelope" rotate={-2} />}
            {s.card_front && <Figure src={s.card_front} alt="Card front" rotate={2} narrow />}
            {s.card_inside_left && s.card_inside_right ? (
              <div className="flex w-full flex-col gap-3 sm:flex-row">
                <Figure src={s.card_inside_left} alt="Inside left" rotate={-1} />
                <Figure src={s.card_inside_right} alt="Inside right" rotate={1} />
              </div>
            ) : (
              s.card_back && <Figure src={s.card_back} alt="Card back" rotate={-1} narrow />
            )}
          </div>
        )}
        {reason && (
          <button className="btn-sticker tomato" onClick={() => window.location.reload()}>
            Try again
          </button>
        )}
      </div>
    </main>
  );
}

function Figure({ src, alt, rotate, narrow }: { src: string; alt: string; rotate: number; narrow?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={`card-paper w-full ${narrow ? "max-w-sm" : ""} p-2`}
      style={{ transform: `rotate(${rotate}deg)` }}
    />
  );
}
