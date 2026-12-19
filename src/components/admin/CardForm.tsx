"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ENVELOPES,
  SURFACES,
  surfacesFor,
  type CardPages,
  SURFACE_LABELS,
  guessSurface,
  surfacePx,
  templateFileName,
  type EnvelopeStyleId,
  type Surface,
} from "@/lib/templates";
import { DEFAULT_BG } from "@/lib/config";
import { StylePicker } from "./StylePicker";
import { SealPicker } from "./SealPicker";
import { DEFAULT_SEAL, type SealConfig } from "@/lib/seal";
import { BackgroundPicker, toViewerBg, type BgValue } from "./BackgroundPicker";
import type { FormSource } from "./formSource";
import { UploadSlot, type SlotState } from "./UploadSlot";
import { getEncoder } from "./encoder";
import { putWithRetry, runLimited } from "./upload";
import { ViewerLazy } from "@/components/viewer/ViewerLazy";
import type { ViewerCard } from "@/components/viewer/types";
import { Confetti, type ConfettiHandle } from "@/components/ui/Confetti";
import { FlyingEnvelope } from "@/components/ui/FlyingEnvelope";

/** Slots start "kept" from the source design when it has that surface (and the same envelope). */
function startSlots(source: FormSource | undefined, style: EnvelopeStyleId) {
  return Object.fromEntries(SURFACES.map((s) => [s, keptSlot(source, style, s)])) as Record<Surface, SlotState>;
}
function keptSlot(source: FormSource | undefined, style: EnvelopeStyleId, s: Surface): SlotState {
  const r = source && source.style === style ? source.surfaces[s] : undefined;
  return r ? { status: "kept", previewUrl: r.half, remote: r, message: source!.kind === "edit" ? "Current artwork" : "From the original" } : { status: "empty" };
}

type AudioState = { kind: "new"; file: File; url: string; type: string; ext: "mp3" | "m4a" } | { kind: "kept"; url: string; name: string; ext: "mp3" | "m4a" } | null;
const MAX_AUDIO = 15 * 1024 * 1024;

type Phase = { kind: "editing" } | { kind: "uploading"; frac: number; label: string } | { kind: "done"; url: string } | { kind: "failed"; error: string };

function audioType(f: File): { type: string; ext: "mp3" | "m4a" } | null {
  const n = f.name.toLowerCase();
  if (f.type === "audio/mpeg" || n.endsWith(".mp3")) return { type: "audio/mpeg", ext: "mp3" };
  if (/audio\/(mp4|x-m4a|aac|m4a)/.test(f.type) || n.endsWith(".m4a") || n.endsWith(".aac") || n.endsWith(".mp4")) return { type: "audio/mp4", ext: "m4a" };
  return null;
}

export function CardForm({ source }: { source?: FormSource }) {
  const editing = source?.kind === "edit";
  const [title, setTitle] = useState(source?.title ?? "");
  const [style, setStyle] = useState<EnvelopeStyleId>(source?.style ?? "A7-pointed-flap");
  const [pages, setPages] = useState<CardPages>(source?.pages ?? 4);
  const needed = useMemo(() => surfacesFor(pages), [pages]);
  const [slots, setSlots] = useState<Record<Surface, SlotState>>(() => startSlots(source, source?.style ?? "A7-pointed-flap"));
  const [audio, setAudio] = useState<AudioState>(source?.audio ? { kind: "kept", ...source.audio } : null);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [volume, setVolume] = useState(source?.volume ?? 0.7);
  const [bg, setBg] = useState<BgValue>(source?.background ?? null);
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [bulkOver, setBulkOver] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "editing" });
  const [preview, setPreview] = useState<ViewerCard | null>(null);
  const [copied, setCopied] = useState(false);
  const [seal, setSeal] = useState<SealConfig | null>(source ? source.seal : DEFAULT_SEAL);
  const [sealDraft, setSealDraft] = useState<SealConfig>(source?.seal ?? DEFAULT_SEAL);
  const tokens = useRef<Record<string, number>>({});
  const styleRef = useRef(style);
  const confetti = useRef<ConfettiHandle>(null);
  const bulkInput = useRef<HTMLInputElement>(null);

  const spec = ENVELOPES[style];

  const process = useCallback(async (surface: Surface, file: File, st: EnvelopeStyleId) => {
    const tok = (tokens.current[surface] = (tokens.current[surface] ?? 0) + 1);
    setSlots((s) => {
      if (s[surface].file && s[surface].file !== file) URL.revokeObjectURL(s[surface].previewUrl!);
      return {
        ...s,
        [surface]: { file, previewUrl: s[surface].file === file ? s[surface].previewUrl : URL.createObjectURL(file), status: "processing" },
      };
    });
    const res = await getEncoder().encode({
      buffer: await file.arrayBuffer(),
      expected: surfacePx(st, surface),
      label: SURFACE_LABELS[surface],
      og: surface === "envelope_front" ? { bg: DEFAULT_BG[0] } : undefined,
    });
    if (tokens.current[surface] !== tok || styleRef.current !== st) return; // superseded
    setSlots((s) => ({
      ...s,
      [surface]: res.ok
        ? {
            ...s[surface],
            status: res.status,
            message: res.notice ?? `Lossless ✓ (${(res.full.byteLength / 1024 / 1024).toFixed(1)} MB, ${(res.ms / 1000).toFixed(1)}s)`,
            warning: res.warning,
            full: new Blob([res.full], { type: "image/webp" }),
            half: new Blob([res.half], { type: "image/webp" }),
            og: res.og ? new Blob([res.og], { type: "image/jpeg" }) : undefined,
          }
        : { ...s[surface], status: "error", message: res.error, full: undefined, half: undefined, og: undefined },
    }));
  }, []);

  // changing style changes the required sizes → re-check everything
  const changeStyle = (st: EnvelopeStyleId) => {
    styleRef.current = st;
    setStyle(st);
    for (const s of SURFACES) {
      const f = slots[s].file;
      if (f) process(s, f, st);
    }
    // artwork from the original only fits its own envelope
    setSlots((all) => {
      const next = { ...all };
      for (const s of SURFACES) if (!all[s].file) next[s] = keptSlot(source, st, s);
      return next;
    });
  };

  /** remove a new upload: back to the original artwork if there is one, else empty */
  const clear = (s: Surface) => {
    tokens.current[s] = (tokens.current[s] ?? 0) + 1;
    setSlots((all) => {
      if (all[s].file) URL.revokeObjectURL(all[s].previewUrl!);
      return { ...all, [s]: keptSlot(source, style, s) };
    });
  };

  const bulk = (files: FileList | File[]) => {
    const list = Array.from(files);
    const matched: string[] = [];
    const skipped: string[] = [];
    const unneeded: string[] = [];
    for (const f of list) {
      if (audioType(f)) {
        pickAudio(f);
        matched.push(`${f.name} → music`);
        continue;
      }
      const s = guessSurface(f.name);
      if (s && !needed.includes(s)) {
        unneeded.push(f.name);
        continue;
      }
      if (s) {
        process(s, f, style);
        matched.push(`${f.name} → ${SURFACE_LABELS[s]}`);
      } else skipped.push(f.name);
    }
    setBulkMsg(
      `Matched ${matched.length} file${matched.length === 1 ? "" : "s"}.` +
        (unneeded.length ? ` Skipped ${unneeded.join(", ")}: a 2-face card has no inside pages.` : "") +
        (skipped.length ? ` Couldn't tell where these go: ${skipped.join(", ")}. Drop them on a slot instead.` : ""),
    );
  };

  const pickAudio = (f: File) => {
    setAudioErr(null);
    const t = audioType(f);
    if (!t) return setAudioErr("Music must be an mp3 or m4a/AAC file.");
    if (f.size > MAX_AUDIO) return setAudioErr(`That's ${(f.size / 1024 / 1024).toFixed(1)} MB. Max is 15 MB.`);
    setAudio((a) => {
      if (a?.kind === "new") URL.revokeObjectURL(a.url);
      return { kind: "new", file: f, url: URL.createObjectURL(f), ...t };
    });
  };

  const isReady = (s: Surface) => slots[s].status === "valid" || slots[s].status === "resized" || slots[s].status === "kept";
  const readyCount = needed.filter(isReady).length;
  const processing = needed.some((s) => slots[s].status === "processing");
  const allReady = readyCount === needed.length && !processing;

  const previewCard = useMemo<ViewerCard | null>(() => {
    if (!allReady) return null;
    const full: Partial<Record<Surface, string>> = {};
    const half: Partial<Record<Surface, string>> = {};
    for (const s of needed) {
      const r = slots[s].status === "kept" ? slots[s].remote : undefined;
      full[s] = r ? r.full : URL.createObjectURL(slots[s].full!);
      half[s] = r ? r.half : URL.createObjectURL(slots[s].half!);
    }
    return { title, style, pages, surfaces: { "2048": full, "1024": half }, fixedTier: true, audioUrl: audio?.url ?? null, audioFormat: audio?.ext, audioVolume: volume };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allReady, slots, style, audio, pages, needed]);
  useEffect(
    () => () => {
      if (!previewCard) return;
      for (const t of ["2048", "1024"] as const) for (const u of Object.values(previewCard.surfaces[t])) if (u?.startsWith("blob:")) URL.revokeObjectURL(u);
    },
    [previewCard],
  );

  const submit = async () => {
    if (!allReady) return;
    setPhase({ kind: "uploading", frac: 0, label: "Licking the envelope…" });
    try {
      const keep = needed.filter((s) => slots[s].status === "kept");
      const blobs: Record<string, { blob: Blob; type: string }> = {};
      if (!keep.includes("envelope_front")) blobs.og = { blob: slots.envelope_front.og!, type: "image/jpeg" };
      for (const s of needed) {
        if (keep.includes(s)) continue;
        blobs[`${s}@2048`] = { blob: slots[s].full!, type: "image/webp" };
        blobs[`${s}@1024`] = { blob: slots[s].half!, type: "image/webp" };
      }
      if (audio?.kind === "new") blobs.audio = { blob: audio.file, type: audio.type };
      if (bg?.kind === "image" && bg.blob) blobs.background = { blob: bg.blob, type: "image/webp" };

      const files = Object.entries(blobs)
        .filter(([k]) => k !== "audio" && k !== "background")
        .map(([k, v]) => (k === "og" ? { variant: "og", contentType: v.type, bytes: v.blob.size } : { surface: k.split("@")[0], variant: k.split("@")[1], contentType: v.type, bytes: v.blob.size }));
      const body = {
        title,
        envelopeStyle: style,
        pages,
        seal,
        audioVolume: volume,
        files,
        keep,
        audio: audio?.kind === "kept" ? { keep: true } : audio ? { contentType: audio.type, bytes: audio.file.size, name: audio.file.name } : null,
        background: bg?.kind === "image" ? (bg.blob ? { kind: "image", bytes: bg.blob.size, color: bg.color } : { kind: "image", keep: true }) : bg,
        source: source && !editing ? { kind: source.kind, id: source.id } : undefined,
      };
      const res = await fetch(editing ? `/api/admin/cards/${source.id}` : "/api/admin/cards", {
        method: editing ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error ?? (editing ? "Couldn't save the changes" : "Couldn't create the card"));

      const total = Math.max(1, Object.values(blobs).reduce((n, b) => n + b.blob.size, 0));
      const done: Record<string, number> = {};
      const tick = () => {
        const sent = Object.values(done).reduce((a, b) => a + b, 0);
        setPhase({ kind: "uploading", frac: sent / total, label: `Posting ${Math.round((sent / total) * 100)}%…` });
      };
      await runLimited(created.uploads as { key: string; url: string }[], 3, async (u) => {
        const b = blobs[u.key];
        await putWithRetry(u.url, b.blob, b.type, (f) => {
          done[u.key] = f * b.blob.size;
          tick();
        });
      });

      setPhase({ kind: "uploading", frac: 1, label: "Stamping it…" });
      const fin = await fetch(`/api/admin/cards/${created.id}/finalize`, { method: "POST" });
      const finJson = await fin.json();
      if (!fin.ok) throw new Error(finJson.error ?? "Couldn't finish the card");
      setPhase({ kind: "done", url: finJson.url });
      setTimeout(() => confetti.current?.burst({ count: 120 }), 150);
    } catch (e) {
      setPhase({ kind: "failed", error: e instanceof Error ? e.message : String(e) });
    }
  };

  // ---------------------------------------------------------------- render
  if (phase.kind === "done") {
    return (
      <div className="relative">
        <Confetti ref={confetti} />
        <div className="card-paper animate-pop-in mx-auto flex max-w-xl flex-col items-center gap-5 px-6 py-10 text-center">
          <FlyingEnvelope size={130} />
          <h2 className="font-display text-4xl font-bold">
            {editing ? (
              <>
                All <span className="squiggle-underline">freshened up!</span>
              </>
            ) : (
              <>
                It&apos;s in the <span className="squiggle-underline">post!</span>
              </>
            )}
          </h2>
          <p className="font-hand text-2xl text-ink-soft">
            {editing ? "Same link as before. Anyone who opens it now sees the new version." : "Here's your link. Send it to someone lovely."}
          </p>
          <div className="flex w-full items-center gap-2 rounded-2xl border-[2.5px] border-ink bg-white p-2">
            <input readOnly value={phase.url} className="min-w-0 flex-1 bg-transparent px-2 font-mono text-sm outline-none" onFocus={(e) => e.target.select()} aria-label="Card link" />
            <button
              className="btn-sticker small mint"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(phase.url);
                } catch {
                  window.prompt("Copy this link:", phase.url);
                }
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
            >
              {copied ? "Copied ✓" : "Copy"}
            </button>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <a className="btn-sticker tomato" href={phase.url} target="_blank" rel="noreferrer">
              Open it ↗
            </a>
            <Link className="btn-sticker ghost" href="/admin">
              Back to my envelopes
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const busy = phase.kind === "uploading";

  return (
    <div className="flex flex-col gap-10 pb-28">
      <Section n={1} title="Give it a name" hint="optional · shows in link previews">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          disabled={busy}
          placeholder="You've got mail ✉️"
          className="w-full max-w-lg rounded-2xl border-[2.5px] border-ink bg-white px-4 py-3 text-lg outline-none focus:shadow-[0_0_0_4px_#ffd166]"
        />
      </Section>

      <Section n={2} title="Pick an envelope" hint="this also picks the card size">
        <StylePicker value={style} onChange={changeStyle} disabled={busy} />
        <PagesPicker value={pages} onChange={setPages} disabled={busy} />
      </Section>

      <Section
        n={3}
        title="Add your artwork"
        hint={`${readyCount} / ${needed.length} ready`}
        extra={
          <a className="btn-sticker ghost small" href="/templates/envelope-templates.zip" download>
            ⬇ Templates
          </a>
        }
      >
        <div
          className={`dashed-drop mb-5 flex flex-col items-center gap-2 rounded-3xl px-4 py-6 text-center transition-colors ${bulkOver ? "bg-butter/60" : "bg-white/40"}`}
          onDragOver={(e) => {
            e.preventDefault();
            setBulkOver(true);
          }}
          onDragLeave={() => setBulkOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setBulkOver(false);
            if (!busy && e.dataTransfer.files?.length) bulk(e.dataTransfer.files);
          }}
        >
          <span className="text-3xl">🧺</span>
          <p className="font-display font-bold">Drop all files at once</p>
          <p className="text-sm text-ink-soft">
            We match them by name, e.g. <code>1_envelope_front.png</code> → Envelope front.
          </p>
          <button type="button" className="btn-sticker small" disabled={busy} onClick={() => bulkInput.current?.click()}>
            Choose files…
          </button>
          <input
            ref={bulkInput}
            type="file"
            multiple
            hidden
            accept=".png,.webp,.jpg,.jpeg,.mp3,.m4a,.aac,image/*,audio/*"
            onChange={(e) => {
              if (e.target.files?.length) bulk(e.target.files);
              e.target.value = "";
            }}
          />
          {bulkMsg && <p className="animate-pop-in text-sm font-semibold">{bulkMsg}</p>}
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {needed.map((s) => (
            <UploadSlot
              key={s}
              index={SURFACES.indexOf(s)}
              surface={s}
              label={SURFACE_LABELS[s]}
              px={surfacePx(style, s)}
              templateUrl={`/templates/${style}/${templateFileName(s)}`}
              state={slots[s]}
              disabled={busy}
              onFile={(f) => process(s, f, style)}
              onClear={() => clear(s)}
              clearLabel={keptSlot(source, style, s).status === "kept" ? "↺ use original" : "remove"}
            />
          ))}
        </div>
      </Section>

      <Section n={4} title="Seal it" hint="optional · a wax seal that cracks open">
        <SealPicker
          value={seal}
          draft={sealDraft}
          disabled={busy}
          onChange={(v, d) => {
            setSeal(v);
            setSealDraft(d);
          }}
        />
      </Section>

      <Section n={5} title="Pick a background" hint="optional · what's behind the envelope">
        <BackgroundPicker value={bg} onChange={setBg} disabled={busy} />
      </Section>

      <Section n={6} title="Add a little music" hint="optional · mp3 or m4a, up to 15 MB">
        <div className="card-paper flex max-w-xl flex-col gap-3 p-4">
          {audio ? (
            <>
              <div className="flex items-center gap-3">
                <span className="animate-wiggle text-3xl">🎶</span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {audio.kind === "new" ? audio.file.name : audio.name}
                  {audio.kind === "kept" && <span className="ml-2 rounded-full border-2 border-ink bg-mint px-2 text-xs">kept</span>}
                </span>
                {audio.kind === "kept" && (
                  <label className="btn-sticker ghost small cursor-pointer">
                    swap
                    <input type="file" hidden accept=".mp3,.m4a,.aac,audio/mpeg,audio/mp4,audio/x-m4a,audio/aac" onChange={(e) => e.target.files?.[0] && pickAudio(e.target.files[0])} disabled={busy} />
                  </label>
                )}
                <button
                  type="button"
                  className="btn-sticker ghost small"
                  disabled={busy}
                  onClick={() => {
                    if (audio.kind === "new") URL.revokeObjectURL(audio.url);
                    setAudio(null);
                  }}
                >
                  remove
                </button>
              </div>
              <audio controls src={audio.url} className="w-full" />
              <label className="flex items-center gap-3 text-sm">
                <span className="font-hand text-xl">starting volume</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="wiggly flex-1"
                  style={{ ["--fill" as string]: `${Math.round(volume * 100)}%` }}
                />
                <span className="w-10 text-right">{Math.round(volume * 100)}%</span>
              </label>
            </>
          ) : (
            <label className="flex cursor-pointer flex-col items-center gap-2 py-4 text-center">
              <span className="text-4xl">📻</span>
              <span className="font-display font-bold">Choose a song</span>
              <span className="text-xs text-ink-soft">It starts softly when the envelope is opened, and loops.</span>
              <input type="file" hidden accept=".mp3,.m4a,.aac,audio/mpeg,audio/mp4,audio/x-m4a,audio/aac" onChange={(e) => e.target.files?.[0] && pickAudio(e.target.files[0])} disabled={busy} />
            </label>
          )}
          {audioErr && (
            <p role="alert" className="text-sm font-semibold text-tomato">
              {audioErr}
            </p>
          )}
        </div>
      </Section>

      <Section n={7} title={editing ? "Peek & save" : "Peek & post"} hint="look at it in 3D before you send it">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-sticker lilac" disabled={!previewCard || busy} onClick={() => setPreview(previewCard && { ...previewCard, seal, background: toViewerBg(bg) })}>
            👀 Preview in 3D
          </button>
          <button type="button" className="btn-sticker tomato" disabled={!allReady || busy} onClick={submit}>
            {busy ? (editing ? "Saving…" : "Posting…") : editing ? "Save changes ✨" : "Create card ✉️"}
          </button>
          {!allReady && <span className="font-hand text-xl text-ink-soft">{processing
                ? "still squishing pixels…"
                : needed.length - readyCount === 1
                  ? "add 1 more picture in step 3 to unlock these ✨"
                  : `add ${needed.length - readyCount} more pictures in step 3 to unlock these ✨`}</span>}
        </div>
        {phase.kind === "failed" && (
          <p role="alert" className="mt-3 max-w-xl rounded-xl border-2 border-tomato bg-tomato/10 px-3 py-2 text-sm font-semibold">
            The pigeon dropped it: {phase.error}. Your files are still here, so just try again.
          </p>
        )}
      </Section>

      {busy && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t-[2.5px] border-ink bg-cream px-4 py-4" role="status" aria-live="polite">
          <div className="mx-auto flex max-w-3xl items-center gap-4">
            <FlyingEnvelope size={56} />
            <div className="flex-1">
              <p className="font-display font-bold">{phase.label}</p>
              <div className="mt-1 h-4 overflow-hidden rounded-full border-2 border-ink bg-white">
                <div
                  className="h-full transition-[width] duration-300"
                  style={{
                    width: `${Math.max(3, phase.frac * 100)}%`,
                    backgroundImage: "repeating-linear-gradient(-45deg, #ff9fc8 0 10px, #ffd166 10px 20px)",
                    backgroundSize: "40px 100%",
                    animation: "marching 0.8s linear infinite",
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50" role="dialog" aria-label="3D preview">
          <ViewerLazy card={preview} />
          <button className="btn-sticker ghost small fixed left-4 top-4 z-[60]" onClick={() => setPreview(null)}>
            ✕ Close preview
          </button>
        </div>
      )}
      <p className="sr-only">{spec.name}</p>
    </div>
  );
}

function Section({ n, title, hint, extra, children }: { n: number; title: string; hint?: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 -rotate-6 items-center justify-center rounded-full border-[2.5px] border-ink bg-bubblegum font-display text-lg font-bold shadow-[0_3px_0_0_#3a2c27]">
          {n}
        </span>
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        {hint && <span className="font-hand text-xl text-ink-soft">{hint}</span>}
        {extra && <span className="ml-auto">{extra}</span>}
      </div>
      {children}
    </section>
  );
}

function PagesPicker({ value, onChange, disabled }: { value: CardPages; onChange: (p: CardPages) => void; disabled?: boolean }) {
  const opts: { v: CardPages; title: string; sub: string; art: React.ReactNode }[] = [
    {
      v: 2,
      title: "2 faces",
      sub: "flat card · front + back",
      art: (
        <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden>
          <rect x="18" y="6" width="28" height="36" rx="2" fill="#fff" stroke="currentColor" strokeWidth="2.5" transform="rotate(-6 32 24)" />
          <path d="M26 20h12M26 26h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" transform="rotate(-6 32 24)" />
        </svg>
      ),
    },
    {
      v: 4,
      title: "4 faces",
      sub: "folded card · front, inside ×2, back",
      art: (
        <svg viewBox="0 0 64 48" className="h-12 w-16" aria-hidden>
          <path d="M32 8 L10 4 L10 42 L32 44 Z" fill="#fff" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M32 8 L54 4 L54 42 L32 44 Z" fill="#fff" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M16 18h10M16 24h8M38 18h10M38 24h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ),
    },
  ];
  return (
    <fieldset className="mt-2">
      <legend className="mb-2 font-bold">How many faces does the card have?</legend>
      <div className="flex flex-wrap gap-3" role="radiogroup">
        {opts.map((o) => {
          const sel = o.v === value;
          return (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={sel}
              disabled={disabled}
              onClick={() => onChange(o.v)}
              className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-2 text-left transition ${
                sel ? "border-ink bg-butter shadow-[3px_3px_0_var(--color-ink)]" : "border-ink/20 bg-white hover:-translate-y-0.5 hover:border-ink/60"
              }`}
            >
              {o.art}
              <span className="flex flex-col">
                <span className="font-display text-lg font-bold leading-tight">{o.title}</span>
                <span className="text-sm text-ink-soft">{o.sub}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
