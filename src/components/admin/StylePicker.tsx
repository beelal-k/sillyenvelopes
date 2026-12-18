"use client";

import { ENVELOPES, ENVELOPE_IDS, CARDS, flapPath, pathToSvg, type EnvelopeStyleId } from "@/lib/templates";

const COLORS: Record<EnvelopeStyleId, [string, string]> = {
  "A7-square-flap": ["#8ec9ff", "#ffd166"],
  "A7-pointed-flap": ["#ff9fc8", "#b9a6f6"],
  "A7-euro-flap": ["#7fd6b4", "#ff6b5b"],
  "Square-6.5-contour-flap": ["#ffd166", "#8ec9ff"],
};

export function EnvelopeIllustration({ id, size = 120 }: { id: EnvelopeStyleId; size?: number }) {
  const e = ENVELOPES[id];
  const W = 100;
  const H = (100 * e.height) / e.width;
  const fh = e.flapDepth * H;
  const [body, flap] = COLORS[id];
  return (
    <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} width={size} height={(size * (H + 8)) / (W + 8)} aria-hidden>
      <rect x="0" y="0" width={W} height={H} rx="3" fill={body} stroke="#3a2c27" strokeWidth="2.2" />
      <path d={pathToSvg(flapPath(e.flap, W, fh))} fill={flap} stroke="#3a2c27" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx={W / 2} cy={fh * 0.82} r="4.5" fill="#ff6b5b" stroke="#3a2c27" strokeWidth="1.6" />
    </svg>
  );
}

export function StylePicker({ value, onChange, disabled }: { value: EnvelopeStyleId; onChange: (v: EnvelopeStyleId) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Envelope style" className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {ENVELOPE_IDS.map((id, i) => {
        const e = ENVELOPES[id];
        const on = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(id)}
            className={`group relative flex flex-col items-center gap-2 rounded-3xl border-[2.5px] border-ink px-3 pb-3 pt-4 text-center transition-all ${
              on ? "bg-butter shadow-[0_5px_0_0_#3a2c27] -translate-y-1" : "bg-cream shadow-[0_3px_0_0_#3a2c27] hover:-translate-y-0.5"
            } disabled:opacity-60`}
            style={{ transform: on ? `rotate(${i % 2 ? 1.5 : -1.5}deg)` : undefined }}
          >
            {on && <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-ink bg-tomato text-sm text-white">✓</span>}
            <span className="transition-transform group-hover:scale-105 group-hover:-rotate-3">
              <EnvelopeIllustration id={id} size={104} />
            </span>
            <span className="font-display text-sm font-bold leading-tight">{e.name}</span>
            <span className="font-hand text-lg leading-none text-ink-soft">{e.blurb}</span>
            <span className="text-[11px] text-ink-soft">{CARDS[e.card].name}</span>
          </button>
        );
      })}
    </div>
  );
}
