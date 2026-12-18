"use client";

import { useEffect, useState } from "react";
import { FlyingEnvelope } from "@/components/ui/FlyingEnvelope";
import { Doodles } from "@/components/ui/Doodles";

const LINES = [
  "Licking the stamp…",
  "Fluffing the envelope…",
  "Asking the mail pigeon nicely…",
  "Ironing out the creases…",
  "Sprinkling a little glitter…",
  "Sealing it with a kiss…",
];

export function LoadingScreen({ progress, visible }: { progress: number; visible: boolean }) {
  const [line, setLine] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setLine((l) => (l + 1) % LINES.length), 1800);
    return () => clearInterval(id);
  }, []);
  const pct = Math.round(progress * 100);
  return (
    <div
      className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-6 transition-opacity duration-700"
      style={{ opacity: visible ? 1 : 0, pointerEvents: visible ? "auto" : "none", background: "linear-gradient(160deg, var(--bg-a), var(--bg-b))" }}
      role="status"
      aria-live="polite"
      aria-label={`Loading your envelope, ${pct}%`}
    >
      <Doodles />
      <FlyingEnvelope size={120} />
      <p className="font-hand text-3xl text-ink" key={line} style={{ animation: "pop-in 0.45s both" }}>
        {LINES[line]}
      </p>
      <div className="relative h-5 w-64 max-w-[75vw] overflow-hidden rounded-full border-[2.5px] border-ink bg-cream shadow-[0_3px_0_0_#3a2c27]">
        <div
          className="h-full rounded-full transition-[width] duration-300 ease-out"
          style={{
            width: `${Math.max(4, pct)}%`,
            backgroundImage: "repeating-linear-gradient(-45deg, #ff9fc8 0 10px, #ffd166 10px 20px)",
            backgroundSize: "40px 100%",
            animation: "marching 0.8s linear infinite",
          }}
        />
      </div>
      <p className="font-display text-sm text-ink-soft">{pct}%</p>
    </div>
  );
}
