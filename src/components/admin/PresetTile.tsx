"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface Props {
  id: string;
  name: string;
  styleName: string;
  thumb: string | null;
  bg: string;
  hasAudio: boolean;
  index: number;
}

export function PresetTile(p: Props) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tilt = [1, -1.2, 0.6, -0.4][p.index % 4];

  const del = async () => {
    setDeleting(true);
    setErr(null);
    const res = await fetch(`/api/admin/presets/${p.id}`, { method: "DELETE" });
    if (!res.ok) {
      setErr((await res.json().catch(() => ({}))).error ?? "Couldn't delete");
      setDeleting(false);
      return;
    }
    router.refresh();
  };

  return (
    <li className="relative w-56 shrink-0 snap-start overflow-hidden rounded-3xl border-[2.5px] border-ink bg-cream shadow-[0_4px_0_0_#3a2c27]" style={{ transform: `rotate(${tilt}deg)` }}>
      <span className="absolute left-2 top-2 z-[1] rounded-full border-2 border-ink bg-butter px-2 text-xs font-bold">⭐ preset</span>
      {p.hasAudio && <span className="absolute right-2 top-2 z-[1] rounded-full border-2 border-ink bg-mint px-2 text-xs font-bold">♪</span>}
      <div className="flex aspect-[1.5] items-center justify-center border-b-[2.5px] border-ink" style={{ background: p.bg }}>
        {p.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-contain p-4" />
        ) : (
          <span className="text-4xl">✉️</span>
        )}
      </div>
      <div className="flex flex-col gap-2 p-3">
        <div>
          <p className="truncate font-display font-bold leading-tight">{p.name}</p>
          <p className="text-xs text-ink-soft">{p.styleName}</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/admin/new?from=preset:${p.id}`} className="btn-sticker small tomato flex-1 text-center">
            Use it ✨
          </Link>
          <button className="btn-sticker small ghost" onClick={() => setConfirm(true)} aria-label={`Delete preset ${p.name}`}>
            🗑
          </button>
        </div>
        {err && <p className="text-xs text-tomato">{err}</p>}
      </div>
      {confirm && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-cream/95 p-4 text-center animate-pop-in" role="alertdialog" aria-label="Confirm delete">
          <p className="font-display font-bold">Delete this preset?</p>
          <p className="text-xs text-ink-soft">Cards you made from it keep working.</p>
          <div className="flex gap-2">
            <button className="btn-sticker small ghost" onClick={() => setConfirm(false)} disabled={deleting}>
              Keep
            </button>
            <button className="btn-sticker small tomato" onClick={del} disabled={deleting}>
              {deleting ? "…" : "Delete"}
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
