"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Surface } from "@/lib/templates";
import type { LoadedAssets } from "./loadAssets";
import { PageTurn, Sparkles, planTurn, type TurnPlan } from "./PageTurn";

const LABELS: Partial<Record<Surface, string>> = {
  card_front: "Front",
  card_inside_left: "Inside left",
  card_inside_right: "Inside right",
  card_back: "Back",
};

const MAX_ZOOM = 5;
const DOUBLE_TAP_MS = 280;
const SWIPE_PX = 60;

interface View {
  z: number;
  x: number;
  y: number;
}

/** Paints a (vertically flipped, see loadAssets) ImageBitmap the right way up. */
function PageCanvas({ bitmap, width, height }: { bitmap: ImageBitmap; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = bitmap.width;
    c.height = bitmap.height;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(1, 0, 0, -1, 0, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
  }, [bitmap]);
  return <canvas ref={ref} style={{ width, height }} className="block rounded-[3px] bg-white shadow-[0_18px_50px_-12px_rgba(60,40,30,0.45),0_2px_6px_rgba(60,40,30,0.18)]" />;
}

interface Props {
  faces: Surface[];
  start: Surface;
  assets: LoadedAssets;
  /** called once the closing animation is done, with the face the reader stopped on */
  onClose: (face: Surface) => void;
}

/**
 * Full-screen, flat view of one card face so it's easy to read on a phone.
 * Pinch / double-tap / ctrl+wheel to zoom, drag to pan, swipe or arrows to change page,
 * tap (or ✕ / Esc) to go back to the 3D card.
 */
export function ReadingView({ faces, start, assets, onClose }: Props) {
  const [idx, setIdx] = useState(Math.max(0, faces.indexOf(start)));
  /** -1/1 = simple slide (reduced motion), 0 = first open, 2 = just finished a page turn */
  const [dir, setDir] = useState(0);
  const [turn, setTurn] = useState<{ plan: TurnPlan; n: number } | null>(null);
  const [landed, setLanded] = useState(0);
  const reduced = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const [view, setViewState] = useState<View>({ z: 1, x: 0, y: 0 });
  const [swipe, setSwipe] = useState(0);
  const [live, setLive] = useState(false); // a finger is down: no transform easing
  const [closing, setClosing] = useState(false);
  const [zoomedOnce, setZoomedOnce] = useState(false);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef(view);
  const face = faces[idx];
  const bitmap = assets.textures[face]?.image as ImageBitmap | undefined;

  const setView = useCallback((v: View) => {
    viewRef.current = v;
    setViewState(v);
  }, []);

  // stage size → page "fit" size
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setStage({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const fit = useMemo(() => {
    if (!bitmap || !stage.w) return { w: 0, h: 0 };
    const padX = stage.w < 640 ? 20 : 96;
    const padY = 76;
    const W = Math.max(50, stage.w - padX * 2);
    const H = Math.max(50, stage.h - padY * 2);
    const a = bitmap.width / bitmap.height;
    const w = Math.min(W, H * a);
    return { w, h: w / a };
  }, [bitmap, stage]);

  const clampView = useCallback(
    (v: View): View => {
      const z = Math.min(MAX_ZOOM, Math.max(1, v.z));
      const mx = Math.max(0, (fit.w * z - stage.w) / 2 + 24);
      const my = Math.max(0, (fit.h * z - stage.h) / 2 + 24);
      return { z, x: z <= 1.001 ? 0 : Math.min(mx, Math.max(-mx, v.x)), y: z <= 1.001 ? 0 : Math.min(my, Math.max(-my, v.y)) };
    },
    [fit, stage],
  );

  /** zoom to z keeping the point p (px from stage centre) still */
  const zoomAt = useCallback(
    (z: number, px: number, py: number, from = viewRef.current) => {
      const cx = (px - from.x) / from.z;
      const cy = (py - from.y) / from.z;
      const nz = Math.min(MAX_ZOOM, Math.max(1, z));
      setView(clampView({ z: nz, x: px - nz * cx, y: py - nz * cy }));
      if (nz > 1.05) setZoomedOnce(true);
    },
    [clampView, setView],
  );

  const close = useCallback(() => {
    if (closing) return;
    setClosing(true);
    setTimeout(() => onClose(faces[idx]), 220);
  }, [closing, onClose, faces, idx]);

  const go = useCallback(
    (d: number) => {
      const n = idx + d;
      if (n < 0 || n >= faces.length || turn) return;
      if (reduced) setDir(d);
      else {
        setDir(2);
        setTurn({ plan: planTurn(faces, faces[idx], faces[n]), n });
      }
      setIdx(n);
      setView({ z: 1, x: 0, y: 0 });
      setSwipe(0);
    },
    [idx, faces, setView, turn, reduced],
  );

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "+" || e.key === "=") zoomAt(viewRef.current.z * 1.5, 0, 0);
      else if (e.key === "-") zoomAt(viewRef.current.z / 1.5, 0, 0);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, go, zoomAt]);

  // ---- gestures ---------------------------------------------------------------
  const g = useRef({
    pts: new Map<number, { x: number; y: number }>(),
    start: null as null | { x: number; y: number; t: number; view: View },
    pinch: null as null | { d0: number; m0: { x: number; y: number }; view: View },
    multi: false,
    lastTap: { t: 0, x: 0, y: 0 },
    closeTimer: 0 as number | ReturnType<typeof setTimeout>,
  });

  const rel = (x: number, y: number) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const s = g.current;
    s.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
    setLive(true);
    if (s.pts.size === 2) {
      const [a, b] = [...s.pts.values()];
      s.multi = true;
      s.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), m0: rel((a.x + b.x) / 2, (a.y + b.y) / 2), view: viewRef.current };
      setSwipe(0);
    } else if (s.pts.size === 1) {
      s.multi = false;
      s.start = { x: e.clientX, y: e.clientY, t: performance.now(), view: viewRef.current };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s.pts.has(e.pointerId)) return;
    s.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (s.pinch && s.pts.size === 2) {
      const [a, b] = [...s.pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const m = rel((a.x + b.x) / 2, (a.y + b.y) / 2);
      const p0 = s.pinch.view;
      const z = Math.min(MAX_ZOOM, Math.max(0.8, (p0.z * d) / Math.max(1, s.pinch.d0)));
      // keep the content under the first midpoint under the fingers' midpoint
      const cx = (s.pinch.m0.x - p0.x) / p0.z;
      const cy = (s.pinch.m0.y - p0.y) / p0.z;
      const v = { z, x: m.x - z * cx, y: m.y - z * cy };
      viewRef.current = v;
      setViewState(v);
      if (z > 1.05) setZoomedOnce(true);
      return;
    }
    if (!s.start || s.multi) return;
    const dx = e.clientX - s.start.x;
    const dy = e.clientY - s.start.y;
    if (viewRef.current.z > 1.02) {
      setView(clampView({ ...s.start.view, x: s.start.view.x + dx, y: s.start.view.y + dy }));
    } else if (faces.length > 1) {
      const atEdge = (dx > 0 && idx === 0) || (dx < 0 && idx === faces.length - 1);
      setSwipe(atEdge ? dx * 0.25 : dx);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s.pts.has(e.pointerId)) return;
    s.pts.delete(e.pointerId);
    if (s.pts.size > 0) {
      // one finger of a pinch lifted: carry on panning with the other
      if (s.pts.size === 1) {
        const [p] = [...s.pts.values()];
        s.pinch = null;
        s.start = { x: p.x, y: p.y, t: performance.now(), view: viewRef.current };
      }
      return;
    }
    setLive(false);
    const wasMulti = s.multi;
    s.pinch = null;
    s.multi = false;
    const st = s.start;
    s.start = null;
    if (wasMulti) {
      setView(clampView(viewRef.current));
      return;
    }
    if (!st) return;
    const dx = e.clientX - st.x;
    const dy = e.clientY - st.y;
    const moved = Math.hypot(dx, dy);
    const dt = performance.now() - st.t;
    if (viewRef.current.z <= 1.02 && Math.abs(swipe) > SWIPE_PX) {
      go(swipe < 0 ? 1 : -1);
      return;
    }
    setSwipe(0);
    if (moved > 8 || dt > 350) return;
    // a tap: double-tap zooms, single tap (when not zoomed) goes back
    const now = performance.now();
    const p = rel(e.clientX, e.clientY);
    const last = s.lastTap;
    if (now - last.t < DOUBLE_TAP_MS && Math.hypot(p.x - last.x, p.y - last.y) < 40) {
      clearTimeout(s.closeTimer);
      s.lastTap = { t: 0, x: 0, y: 0 };
      if (viewRef.current.z > 1.05) setView({ z: 1, x: 0, y: 0 });
      else zoomAt(2.5, p.x, p.y);
      return;
    }
    s.lastTap = { t: now, ...p };
    if (viewRef.current.z <= 1.02) {
      clearTimeout(s.closeTimer);
      s.closeTimer = setTimeout(close, DOUBLE_TAP_MS);
    }
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    const s = g.current;
    s.pts.delete(e.pointerId);
    if (s.pts.size === 0) {
      s.pinch = null;
      s.start = null;
      s.multi = false;
      setLive(false);
      setSwipe(0);
      setView(clampView(viewRef.current));
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    const p = rel(e.clientX, e.clientY);
    zoomAt(viewRef.current.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), p.x, p.y);
  };

  useEffect(() => () => clearTimeout(g.current.closeTimer), []);

  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const zoomed = view.z > 1.02;

  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col bg-cream/85 backdrop-blur-md transition-opacity duration-200 ${closing ? "opacity-0" : "animate-[fade-in_0.2s_ease-out]"}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Reading the card: ${LABELS[face]}`}
    >
      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <span className="rounded-full border-2 border-ink bg-white px-4 py-1.5 font-display text-base font-bold shadow-[3px_3px_0_var(--color-ink)]">
          {LABELS[face]} <span className="font-hand text-lg font-normal text-ink-soft">· {idx + 1} / {faces.length}</span>
        </span>
        <button type="button" onPointerDown={stop} onClick={close} className="icon-btn pointer-events-auto" aria-label="Back to the card">
          ✕
        </button>
      </div>

      {/* the page */}
      <div
        ref={stageRef}
        className="relative flex-1 touch-none select-none overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onWheel={onWheel}
        style={{ cursor: zoomed ? "grab" : "zoom-in" }}
      >
        {turn && fit.w > 0 && (
          <PageTurn
            plan={turn.plan}
            w={fit.w}
            h={fit.h}
            page={(f) => {
              const bmp = assets.textures[f]?.image as ImageBitmap | undefined;
              return bmp ? <PageCanvas bitmap={bmp} width={fit.w} height={fit.h} /> : <div className="h-full w-full rounded-[3px] bg-white" />;
            }}
            onDone={() => {
              setTurn(null);
              setLanded((x) => x + 1);
              try {
                navigator.vibrate?.(8);
              } catch {}
            }}
          />
        )}
        <div className="absolute inset-0 grid place-items-center" style={{ visibility: turn ? "hidden" : undefined }}>
          <div
            key={idx}
            style={{
              transform: `translate(${view.x + swipe}px, ${view.y}px) scale(${view.z}) rotate(${(swipe / 40) * (zoomed ? 0 : 1)}deg)`,
              transition: live ? "none" : "transform 0.28s cubic-bezier(.2,.8,.3,1)",
              animation: closing || dir === 2 ? undefined : dir > 0 ? "page-in-right 0.38s cubic-bezier(.2,.8,.3,1.2)" : dir < 0 ? "page-in-left 0.38s cubic-bezier(.2,.8,.3,1.2)" : "page-pop 0.42s cubic-bezier(.2,.8,.3,1.25)",
            }}
          >
            {bitmap && fit.w > 0 && <PageCanvas bitmap={bitmap} width={fit.w} height={fit.h} />}
          </div>
          {landed > 0 && !zoomed && <Sparkles key={`sparkle-${landed}`} seed={landed} w={fit.w} h={fit.h} />}
        </div>
      </div>

      {/* arrows */}
      {faces.length > 1 && (
        <>
          <button
            type="button"
            onPointerDown={stop}
            onClick={() => go(-1)}
            disabled={idx === 0}
            aria-label="Previous page"
            className="btn-sticker absolute left-2 top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center !p-0 text-2xl disabled:pointer-events-none disabled:opacity-0 sm:left-6"
          >
            ‹
          </button>
          <button
            type="button"
            onPointerDown={stop}
            onClick={() => go(1)}
            disabled={idx === faces.length - 1}
            aria-label="Next page"
            className="btn-sticker absolute right-2 top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center !p-0 text-2xl disabled:pointer-events-none disabled:opacity-0 sm:right-6"
          >
            ›
          </button>
        </>
      )}

      {/* dots + tip */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {faces.length > 1 && (
          <div className="flex gap-2">
            {faces.map((f, i) => (
              <span key={f} className={`size-2.5 rounded-full border-2 border-ink transition ${i === idx ? "scale-125 bg-tomato" : "bg-white"}`} />
            ))}
          </div>
        )}
        <span className={`font-hand text-lg text-ink-soft transition-opacity duration-500 ${zoomedOnce ? "opacity-0" : "opacity-100"}`}>
          pinch or double-tap to zoom · tap to go back
        </span>
      </div>
    </div>
  );
}
