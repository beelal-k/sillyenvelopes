"use client";

import { useEffect, useRef, useState } from "react";
import { SEAL_COLORS, SEAL_DESIGNS, sealUsesLetter, type SealConfig } from "@/lib/seal";
import { ensureSealFont, renderSealPreview } from "@/components/viewer/sealArt";

function useFontReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    ensureSealFont().then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

export function SealPreview({ cfg, size, className }: { cfg: SealConfig; size: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fontReady = useFontReady();
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = Math.round(size * dpr);
    renderSealPreview(c, cfg);
  }, [cfg, size, fontReady]);
  return <canvas ref={ref} style={{ width: size, height: size }} className={className} aria-hidden />;
}

interface Props {
  value: SealConfig | null;
  /** remembered settings while the seal is switched off */
  draft: SealConfig;
  onChange: (v: SealConfig | null, draft: SealConfig) => void;
  disabled?: boolean;
}

export function SealPicker({ value, draft, onChange, disabled }: Props) {
  const on = !!value;
  const cfg = value ?? draft;
  const set = (patch: Partial<SealConfig>) => {
    const next = { ...cfg, ...patch };
    onChange(on ? next : null, next);
  };
  const isPreset = SEAL_COLORS.some((c) => c.hex === cfg.color);

  return (
    <div className="flex flex-col gap-5">
      <label className="flex w-fit cursor-pointer items-center gap-3 rounded-full border-2 border-ink bg-white px-4 py-2 font-bold shadow-[3px_3px_0_var(--color-ink)]">
        <input
          type="checkbox"
          className="size-5 accent-[var(--color-tomato)]"
          checked={on}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked ? cfg : null, cfg)}
        />
        Seal it with wax
      </label>

      <div className={`grid gap-6 transition-opacity md:grid-cols-[auto_1fr] ${on ? "" : "pointer-events-none opacity-40"}`} aria-disabled={!on}>
        <div className="flex flex-col items-center gap-2">
          <div className="grid size-[200px] place-items-center rounded-3xl border-2 border-dashed border-ink/30 bg-cream">
            <SealPreview cfg={cfg} size={170} className="animate-[wiggle_3s_ease-in-out_infinite]" />
          </div>
          <span className="font-hand text-lg text-ink-soft">pull it up to break it 💥</span>
        </div>

        <div className="flex flex-col gap-5">
          <fieldset>
            <legend className="mb-2 font-bold">Design</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup">
              {SEAL_DESIGNS.map((d) => {
                const sel = cfg.design === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    role="radio"
                    aria-checked={sel}
                    disabled={disabled || !on}
                    onClick={() => set({ design: d.id })}
                    className={`flex w-[5.5rem] flex-col items-center gap-1 rounded-2xl border-2 px-1 pb-1.5 pt-2 text-xs font-bold transition ${
                      sel ? "border-ink bg-butter shadow-[3px_3px_0_var(--color-ink)]" : "border-ink/20 bg-white hover:-translate-y-0.5 hover:border-ink/60"
                    }`}
                  >
                    <SealPreview cfg={{ ...cfg, design: d.id }} size={56} />
                    {d.name}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {sealUsesLetter(cfg.design) && (
            <label className="flex flex-col gap-1">
              <span className="font-bold">Letter</span>
              <input
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                maxLength={2}
                value={cfg.letter}
                disabled={disabled || !on}
                onChange={(e) => {
                  const v = e.target.value.toLocaleUpperCase().replace(/[^\p{L}\p{N}&]/gu, "").slice(0, 2);
                  set({ letter: v || cfg.letter.slice(0, 0) });
                }}
                onBlur={() => !cfg.letter && set({ letter: "A" })}
                className="w-24 rounded-xl border-2 border-ink bg-white px-3 py-2 text-center font-display text-2xl font-bold uppercase"
                aria-describedby="seal-letter-hint"
              />
              <span id="seal-letter-hint" className="text-sm text-ink-soft">
                One or two characters, like an initial or a monogram.
              </span>
            </label>
          )}

          <fieldset>
            <legend className="mb-2 font-bold">Wax colour</legend>
            <div className="flex flex-wrap items-center gap-2">
              {SEAL_COLORS.map((c) => {
                const sel = cfg.color === c.hex && cfg.metallic === c.metallic;
                return (
                  <button
                    key={c.name}
                    type="button"
                    title={c.name}
                    aria-label={`${c.name}${c.metallic ? " (shimmer)" : ""}`}
                    aria-pressed={sel}
                    disabled={disabled || !on}
                    onClick={() => set({ color: c.hex, metallic: c.metallic })}
                    className={`size-9 rounded-full border-2 transition hover:scale-110 ${sel ? "scale-110 border-ink ring-2 ring-ink ring-offset-2 ring-offset-cream" : "border-ink/30"}`}
                    style={{
                      background: c.metallic
                        ? `radial-gradient(circle at 30% 30%, #fff8 0, transparent 45%), linear-gradient(135deg, ${c.hex}, color-mix(in srgb, ${c.hex} 60%, #000))`
                        : `radial-gradient(circle at 30% 30%, #fff5 0, transparent 40%), ${c.hex}`,
                    }}
                  />
                );
              })}
              <label
                className={`relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border-2 text-xs font-bold ${
                  !isPreset ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-cream" : "border-ink/30"
                }`}
                title="Pick any colour"
                style={{ background: !isPreset ? cfg.color : "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}
              >
                <span className="sr-only">Custom colour</span>
                <input
                  type="color"
                  value={cfg.color}
                  disabled={disabled || !on}
                  onChange={(e) => set({ color: e.target.value.toLowerCase() })}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            </div>
            <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-tomato)]"
                checked={cfg.metallic}
                disabled={disabled || !on}
                onChange={(e) => set({ metallic: e.target.checked })}
              />
              Shimmer (metallic wax) ✨
            </label>
          </fieldset>
        </div>
      </div>
    </div>
  );
}
