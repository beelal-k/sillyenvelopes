"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export interface ConfettiHandle {
  burst: (opts?: { x?: number; y?: number; count?: number; hearts?: boolean }) => void;
}

interface P {
  x: number; y: number; vx: number; vy: number; r: number; vr: number;
  s: number; c: string; life: number; shape: 0 | 1 | 2;
}

const COLORS = ["#ff6b5b", "#ffd166", "#7fd6b4", "#b9a6f6", "#ff9fc8", "#8ec9ff"];

/** Lightweight 2D confetti / heart burst overlay. */
export const Confetti = forwardRef<ConfettiHandle>(function Confetti(_, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const parts = useRef<P[]>([]);
  const raf = useRef(0);

  const loop = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== c.clientWidth * dpr) {
      c.width = c.clientWidth * dpr;
      c.height = c.clientHeight * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    parts.current = parts.current.filter((p) => p.life > 0);
    for (const p of parts.current) {
      p.vy += 0.18;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      p.life -= 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life / 30);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.strokeStyle = "#3a2c27";
      ctx.lineWidth = 1.2;
      if (p.shape === 0) {
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      } else if (p.shape === 1) {
        ctx.beginPath();
        ctx.arc(0, 0, p.s / 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const s = p.s / 22;
        ctx.scale(s, s);
        ctx.beginPath();
        ctx.moveTo(0, 8);
        ctx.bezierCurveTo(-12, 0, -8, -11, 0, -4);
        ctx.bezierCurveTo(8, -11, 12, 0, 0, 8);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    if (parts.current.length) raf.current = requestAnimationFrame(loop);
    else raf.current = 0;
  };

  useImperativeHandle(ref, () => ({
    burst: ({ x, y, count = 70, hearts = false } = {}) => {
      if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) count = Math.round(count / 3);
      const c = canvasRef.current;
      if (!c) return;
      const cx = x ?? c.clientWidth / 2;
      const cy = y ?? c.clientHeight * 0.45;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 3 + Math.random() * 7;
        parts.current.push({
          x: cx, y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 4,
          r: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.3,
          s: 8 + Math.random() * 10,
          c: COLORS[(Math.random() * COLORS.length) | 0],
          life: 70 + Math.random() * 50,
          shape: hearts ? 2 : ((Math.random() * 3) | 0) as 0 | 1 | 2,
        });
      }
      if (!raf.current) raf.current = requestAnimationFrame(loop);
    },
  }));

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
});
