"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  playing: boolean;
  muted: boolean;
  volume: number;
  needsTap: boolean;
  onToggle: () => void;
  onVolume: (v: number) => void;
}

export function MusicControls({ playing, muted, volume, needsTap, onToggle, onVolume }: Props) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const audible = playing && !muted;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div ref={boxRef} className="pointer-events-auto relative flex items-center gap-2">
      {needsTap && (
        <button className="btn-sticker small pink animate-bounce-soft" onClick={onToggle}>
          ♪ Tap to play music
        </button>
      )}
      <button
        className="icon-btn"
        onClick={onToggle}
        aria-label={audible ? "Mute music" : "Play music"}
        aria-pressed={audible}
        title={audible ? "Mute music" : "Play music"}
        style={{ background: audible ? "var(--color-mint)" : "var(--color-cream)" }}
      >
        {audible ? <NoteIcon dancing /> : <MutedIcon />}
      </button>
      <button
        className="icon-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label="Music volume"
        aria-expanded={open}
        title="Volume"
      >
        <VolumeIcon level={muted ? 0 : volume} />
      </button>
      {open && (
        <div className="card-paper animate-pop-in absolute right-0 top-14 z-20 flex w-52 flex-col gap-2 px-4 py-3">
          <label htmlFor="se-volume" className="font-hand text-xl leading-none">
            louder? softer? 🎶
          </label>
          <input
            id="se-volume"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => onVolume(Number(e.target.value))}
            className="wiggly w-full"
            style={{ ["--fill" as string]: `${Math.round(volume * 100)}%` }}
            aria-valuetext={`${Math.round(volume * 100)}%`}
          />
        </div>
      )}
    </div>
  );
}

function NoteIcon({ dancing }: { dancing?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden className={dancing ? "animate-wiggle" : ""}>
      <path d="M9 18V5l11-2v13" fill="none" stroke="#3a2c27" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="6.5" cy="18" r="2.8" fill="#ff6b5b" stroke="#3a2c27" strokeWidth="2" />
      <circle cx="17.5" cy="16" r="2.8" fill="#ffd166" stroke="#3a2c27" strokeWidth="2" />
    </svg>
  );
}
function MutedIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <path d="M9 18V5l11-2v13" fill="none" stroke="#3a2c27" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" />
      <circle cx="6.5" cy="18" r="2.8" fill="#ddd" stroke="#3a2c27" strokeWidth="2" />
      <path d="M3 3l18 18" stroke="#ff6b5b" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
function VolumeIcon({ level }: { level: number }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="#ffd166" stroke="#3a2c27" strokeWidth="2" strokeLinejoin="round" />
      {level > 0.05 && <path d="M16 9.5a3.5 3.5 0 0 1 0 5" fill="none" stroke="#3a2c27" strokeWidth="2" strokeLinecap="round" />}
      {level > 0.5 && <path d="M18.5 7a7 7 0 0 1 0 10" fill="none" stroke="#3a2c27" strokeWidth="2" strokeLinecap="round" />}
    </svg>
  );
}
