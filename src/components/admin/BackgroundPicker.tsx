"use client";

import { useRef, useState } from "react";
import { BG_PRESETS, backgroundCss, type ViewerBackground } from "@/lib/background";
import { FlyingEnvelope } from "@/components/ui/FlyingEnvelope";
import { getEncoder } from "./encoder";

/** The form's background: a picture has `blob` when it's new (to upload), none when kept. */
export type BgValue = null | { kind: "colors"; from: string; to: string } | { kind: "image"; url: string; color: string; blob?: Blob; name?: string };

type Mode = "default" | "colors" | "image";
const MAX_INPUT = 40 * 1024 * 1024;

export function toViewerBg(v: BgValue): ViewerBackground | null {
  if (!v) return null;
  return v.kind === "colors" ? v : { kind: "image", url: v.url, color: v.color };
}

export function BackgroundPicker({ value, onChange, disabled }: { value: BgValue; onChange: (v: BgValue) => void; disabled?: boolean }) {
  const [mode, setMode] = useState<Mode>(value ? value.kind : "default");
  const [colors, setColors] = useState<{ from: string; to: string }>(value?.kind === "colors" ? value : { from: BG_PRESETS[1].from, to: BG_PRESETS[1].to });
  const [image, setImage] = useState<Extract<BgValue, { kind: "image" }> | null>(value?.kind === "image" ? value : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pickMode = (m: Mode) => {
    setMode(m);
    onChange(m === "default" ? null : m === "colors" ? { kind: "colors", ...colors } : image);
  };
  const setCols = (c: { from: string; to: string }) => {
    setColors(c);
    onChange({ kind: "colors", ...c });
  };
  const pickFile = async (f: File) => {
    setErr(null);
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) && !/\.(png|jpe?g|webp)$/i.test(f.name)) return setErr("Please use a PNG, JPEG or WebP picture.");
    if (f.size > MAX_INPUT) return setErr("That picture is over 40 MB. Try a smaller one.");
    setBusy(true);
    const res = await getEncoder().encodeBackground(await f.arrayBuffer());
    setBusy(false);
    if (!res.ok) return setErr(res.error);
    const blob = new Blob([res.webp], { type: "image/webp" });
    const next = { kind: "image" as const, url: URL.createObjectURL(blob), color: res.color, blob, name: f.name };
    setImage(next);
    setMode("image");
    onChange(next);
  };

  const shown: ViewerBackground | null = mode === "default" ? null : mode === "colors" ? { kind: "colors", ...colors } : image ? toViewerBg(image) : null;
  const tabs: { m: Mode; label: string }[] = [
    { m: "default", label: "✨ Default" },
    { m: "colors", label: "🎨 Colours" },
    { m: "image", label: "🖼️ Picture" },
  ];

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Background type">
          {tabs.map((t) => (
            <button
              key={t.m}
              type="button"
              role="radio"
              aria-checked={mode === t.m}
              disabled={disabled}
              onClick={() => pickMode(t.m)}
              className={`rounded-full border-2 px-4 py-1.5 font-bold transition ${
                mode === t.m ? "border-ink bg-butter shadow-[3px_3px_0_var(--color-ink)]" : "border-ink/20 bg-white hover:-translate-y-0.5 hover:border-ink/60"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {mode === "default" && <p className="text-sm text-ink-soft">The cosy oat-milk gradient with floating doodles.</p>}

        {mode === "colors" && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2">
              {BG_PRESETS.map((p) => {
                const sel = p.from === colors.from && p.to === colors.to;
                return (
                  <button
                    key={p.name}
                    type="button"
                    disabled={disabled}
                    onClick={() => setCols({ from: p.from, to: p.to })}
                    title={p.name}
                    aria-label={p.name}
                    aria-pressed={sel}
                    className={`size-11 rounded-full border-2 transition hover:-translate-y-0.5 ${sel ? "scale-110 border-ink shadow-[2px_2px_0_var(--color-ink)]" : "border-ink/30"}`}
                    style={{ background: `linear-gradient(160deg, ${p.from}, ${p.to})` }}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              {(["from", "to"] as const).map((k) => (
                <label key={k} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={colors[k]}
                    disabled={disabled}
                    onChange={(e) => setCols({ ...colors, [k]: e.target.value })}
                    className="size-9 cursor-pointer rounded-lg border-2 border-ink bg-white p-0.5"
                  />
                  <span className="font-hand text-xl">{k === "from" ? "top" : "bottom"}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {mode === "image" && (
          <div
            className={`dashed-drop flex flex-col items-center gap-2 rounded-3xl px-4 py-5 text-center transition-colors ${over ? "bg-butter/60" : "bg-white/40"}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f && !disabled && !busy) pickFile(f);
            }}
          >
            <span className="text-3xl">{busy ? <span className="inline-block animate-spin">✿</span> : "🏞️"}</span>
            <p className="font-display font-bold">{busy ? "Squishing it down…" : image ? (image.name ?? "Current picture") : "Drop a picture"}</p>
            <p className="text-xs text-ink-soft">PNG, JPEG or WebP. It fills the screen behind the envelope and gets cropped to fit, so keep the good bits near the middle.</p>
            <button type="button" className="btn-sticker small" disabled={disabled || busy} onClick={() => input.current?.click()}>
              {image ? "Change picture…" : "Choose picture…"}
            </button>
            <input
              ref={input}
              type="file"
              hidden
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickFile(f);
                e.target.value = "";
              }}
            />
          </div>
        )}
        {err && (
          <p role="alert" className="text-sm font-semibold text-tomato">
            {err}
          </p>
        )}
      </div>

      {/* phone-shaped live preview */}
      <div
        className="relative mx-auto flex aspect-[9/16] w-36 shrink-0 items-center justify-center overflow-hidden rounded-[1.6rem] border-[3px] border-ink shadow-[4px_4px_0_var(--color-ink)]"
        style={{ background: backgroundCss(shown) }}
        aria-label="Background preview"
      >
        {!shown && <span className="absolute left-3 top-6 text-xs opacity-40">✦</span>}
        <FlyingEnvelope size={70} />
        <span className="absolute inset-x-0 top-1.5 mx-auto h-1.5 w-10 rounded-full bg-ink/70" />
        {mode === "image" && !image && (
          <span className="absolute inset-x-2 bottom-3 rounded-full bg-white/80 px-2 py-0.5 text-center text-[10px] font-bold">default until you pick one</span>
        )}
      </div>
    </div>
  );
}
