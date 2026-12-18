"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Howl } from "howler";
import { DURATIONS, LS_VOLUME } from "@/lib/config";

function readVolume(fallback: number) {
  try {
    const v = localStorage.getItem(LS_VOLUME);
    if (v !== null && !Number.isNaN(Number(v))) return Math.min(1, Math.max(0, Number(v)));
  } catch {}
  return fallback;
}

export function useMusic(url: string | null | undefined, initialVolume = 0.7, formatHint?: string) {
  const howlRef = useRef<Howl | null>(null);
  const [ready, setReady] = useState(!url);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [volume, setVolumeState] = useState(initialVolume);
  const volRef = useRef(initialVolume);

  useEffect(() => {
    if (!url) return;
    const v = readVolume(initialVolume);
    volRef.current = v;
    setVolumeState(v);
    const ext = formatHint ?? (url.startsWith("blob:") ? undefined : url.split("?")[0].split(".").pop()?.toLowerCase());
    const howl = new Howl({
      src: [url],
      format: ext === "m4a" ? ["m4a", "mp4", "aac"] : ext ? [ext] : undefined,
      loop: true,
      preload: true,
      volume: 0,
      onload: () => setReady(true),
      onloaderror: () => {
        setFailed(true);
        setReady(true);
      },
      onplayerror: () => {
        setNeedsTap(true);
        howl.once("unlock", () => {
          setNeedsTap(false);
          howl.play();
        });
      },
      onplay: () => {
        setPlaying(true);
        setNeedsTap(false);
      },
      onpause: () => setPlaying(false),
      onstop: () => setPlaying(false),
    });
    howlRef.current = howl;
    return () => {
      howl.unload();
      howlRef.current = null;
    };
  }, [url, initialVolume, formatHint]);

  /** Start (called from the "open" tap, which is the unlocking user gesture). */
  const start = useCallback(() => {
    const h = howlRef.current;
    if (!h || failed || h.playing()) return;
    h.volume(0);
    h.play();
    h.fade(0, volRef.current, DURATIONS.musicFadeIn * 1000);
  }, [failed]);

  const toggleMute = useCallback(() => {
    const h = howlRef.current;
    if (!h) return;
    if (!h.playing()) {
      // not started yet (or blocked): treat as "play"
      h.mute(false);
      setMuted(false);
      h.volume(0);
      h.play();
      h.fade(0, volRef.current, 600);
      return;
    }
    setMuted((m) => {
      h.mute(!m);
      return !m;
    });
  }, []);

  const setVolume = useCallback((v: number) => {
    volRef.current = v;
    setVolumeState(v);
    howlRef.current?.volume(v);
    try {
      localStorage.setItem(LS_VOLUME, String(v));
    } catch {}
  }, []);

  return { enabled: !!url && !failed, ready, playing, muted, needsTap, volume, start, toggleMute, setVolume };
}
