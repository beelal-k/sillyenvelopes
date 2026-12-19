"use client";

import { useRef, useState } from "react";
import type { Px, Surface } from "@/lib/templates";

export interface SlotState {
  file?: File;
  previewUrl?: string;
  status: "empty" | "processing" | "valid" | "resized" | "error" | "kept";
  /** artwork reused from the original design (status "kept") */
  remote?: { full: string; half: string };
  message?: string;
  warning?: string;
  full?: Blob;
  half?: Blob;
  og?: Blob;
  ms?: number;
}

interface Props {
  surface: Surface;
  label: string;
  px: Px;
  templateUrl: string;
  state: SlotState;
  index: number;
  disabled?: boolean;
  onFile: (f: File) => void;
  onClear: () => void;
  /** text for the clear link (e.g. "use original" when there's artwork to go back to) */
  clearLabel?: string;
}

const ACCEPT = ".png,.webp,.jpg,.jpeg,image/png,image/webp,image/jpeg";

export function UploadSlot({ label, px, templateUrl, state, index, disabled, onFile, onClear, clearLabel = "remove" }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const tone = ["#ffe7ea", "#e3f6f7", "#fff4cc", "#efe8fb", "#e2f4e7"][index % 5];

  const badge =
    state.status === "valid" ? (
      <span className="rounded-full border-2 border-ink bg-mint px-2 text-xs font-bold">✓ lovely</span>
    ) : state.status === "resized" ? (
      <span className="rounded-full border-2 border-ink bg-butter px-2 text-xs font-bold">⚠ resized</span>
    ) : state.status === "kept" ? (
      <span className="rounded-full border-2 border-ink bg-sky px-2 text-xs font-bold">♻ kept</span>
    ) : state.status === "error" ? (
      <span className="rounded-full border-2 border-ink bg-tomato px-2 text-xs font-bold text-white">✗ oops</span>
    ) : state.status === "processing" ? (
      <span className="rounded-full border-2 border-ink bg-cream px-2 text-xs font-bold">
        <span className="inline-block animate-spin">✿</span> squishing…
      </span>
    ) : null;

  return (
    <div
      className={`relative flex flex-col overflow-hidden rounded-3xl border-[2.5px] border-ink transition-all ${over ? "scale-[1.02] shadow-[0_6px_0_0_#3a2c27]" : "shadow-[0_3px_0_0_#3a2c27]"}`}
      style={{ background: tone }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f && !disabled) onFile(f);
      }}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        className="group relative flex aspect-[1.25] items-center justify-center overflow-hidden bg-white/50 p-3"
        aria-label={`Choose an image for ${label}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={state.previewUrl ?? templateUrl}
          alt=""
          className={`max-h-full max-w-full rounded-md object-contain transition-all duration-300 group-hover:scale-[1.03] ${state.previewUrl ? "" : "opacity-35 grayscale-[30%]"}`}
          style={{ boxShadow: state.previewUrl ? "0 4px 14px rgba(58,44,39,0.25)" : undefined }}
        />
        {!state.previewUrl && (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-ink">
            <span className="text-3xl transition-transform group-hover:-translate-y-1 group-hover:rotate-6">📎</span>
            <span className="font-hand text-xl leading-none">drop or tap</span>
          </span>
        )}
        {state.status === "processing" && <span className="absolute inset-0 animate-pulse bg-white/50" />}
      </button>
      <div className="flex flex-col gap-1 border-t-[2.5px] border-ink bg-cream/90 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-sm font-bold leading-tight">{label}</span>
          {badge}
        </div>
        <span className="text-[11px] text-ink-soft">
          {state.status === "kept" ? "drop a new file to replace it" : `needs ${px.w} × ${px.h} px · PNG best`}
        </span>
        {state.message && (
          <p className={`text-xs ${state.status === "error" ? "font-semibold text-tomato" : "text-ink-soft"}`} role={state.status === "error" ? "alert" : undefined}>
            {state.message}
          </p>
        )}
        {state.warning && <p className="text-xs font-semibold text-[#b07a00]">{state.warning}</p>}
        {state.file && !disabled && (
          <button type="button" onClick={onClear} className="self-start text-xs underline decoration-wavy underline-offset-2 hover:text-tomato">
            {clearLabel}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}
