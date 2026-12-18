"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Props {
  id: string;
  index: number;
  title: string;
  styleName: string;
  createdAt: string;
  status: "uploading" | "ready";
  thumb: string | null;
  link: string;
  hasAudio: boolean;
}

export function CardTile(p: Props) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tilt = [-1.5, 1, -0.5, 1.5][p.index % 4];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(p.link);
    } catch {
      window.prompt("Copy this link:", p.link);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const del = async () => {
    setDeleting(true);
    setErr(null);
    const res = await fetch(`/api/admin/cards/${p.id}`, { method: "DELETE" });
    if (!res.ok) {
      setErr((await res.json().catch(() => ({}))).error ?? "Couldn't delete");
      setDeleting(false);
      return;
    }
    router.refresh();
  };

  return (
    <li className="card-paper group relative flex flex-col overflow-hidden transition-transform hover:-translate-y-1" style={{ transform: `rotate(${tilt}deg)` }}>
      <div className="relative aspect-[1.4] overflow-hidden border-b-[2.5px] border-ink bg-paper">
        {p.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-contain p-4 transition-transform duration-500 group-hover:scale-105 group-hover:-rotate-2" />
        ) : (
          <div className="flex h-full items-center justify-center text-5xl">✉️</div>
        )}
        {p.status !== "ready" && (
          <span className="absolute left-3 top-3 rounded-full border-2 border-ink bg-butter px-2 py-0.5 text-xs font-bold">unfinished upload</span>
        )}
        {p.hasAudio && <span className="absolute right-3 top-3 rounded-full border-2 border-ink bg-mint px-2 py-0.5 text-xs font-bold">♪ music</span>}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h2 className="font-display text-xl font-bold leading-tight">{p.title}</h2>
          <p className="text-sm text-ink-soft">
            {p.styleName} · {new Date(p.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
          </p>
        </div>
        {p.status === "ready" ? (
          <div className="flex flex-wrap gap-2">
            <button className="btn-sticker small mint" onClick={copy}>
              {copied ? "Copied! ✓" : "Copy link"}
            </button>
            <a className="btn-sticker small ghost" href={p.link} target="_blank" rel="noreferrer">
              Preview ↗
            </a>
            <button className="btn-sticker small ghost ml-auto" onClick={() => setConfirm(true)} aria-label={`Delete ${p.title}`}>
              🗑
            </button>
          </div>
        ) : (
          <button className="btn-sticker small ghost self-start" onClick={() => setConfirm(true)}>
            🗑 Remove
          </button>
        )}
        {err && <p className="text-sm text-tomato">{err}</p>}
      </div>

      {confirm && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-cream/95 p-6 text-center animate-pop-in" role="alertdialog" aria-label="Confirm delete">
          <p className="font-display text-lg font-bold">Shred this envelope?</p>
          <p className="text-sm text-ink-soft">The link will stop working for everyone. This can&apos;t be undone.</p>
          <div className="flex gap-2">
            <button className="btn-sticker small ghost" onClick={() => setConfirm(false)} disabled={deleting}>
              Keep it
            </button>
            <button className="btn-sticker small tomato" onClick={del} disabled={deleting}>
              {deleting ? "Shredding…" : "Yes, delete"}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
