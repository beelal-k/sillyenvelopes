"use client";

/**
 * Procedural wax seal. Everything is in "seal units" (outline radius ≈ 1),
 * so the 3D mesh and the admin's 2D preview come from the same functions.
 *
 *  - macroHeight(): the puddle of wax, the pressed plate and the squeezed-up rim
 *  - emblem heights: the design pressed into the plate (drawn on a canvas)
 *  - crack(): the jagged line the seal breaks along when the envelope opens
 */

import * as THREE from "three";
import type { SealConfig } from "@/lib/seal";

export const PLATE_R = 0.66;
const RIM_R = 0.735;
const H_PLATE = 0.07;
const H_PUDDLE = 0.1;
const H_RIM = 0.022;
export const H_EMBLEM = 0.028;
/** texture covers [-TEX_R, TEX_R] in seal units */
export const TEX_R = 1.15;
export const TEX_SIZE = 512;

function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface SealShape {
  /** outline radius at angle θ */
  outline: (theta: number) => number;
  /** crack line y at x */
  crack: (x: number) => number;
  /** crack polyline points (for crumbs) */
  crackPts: { x: number; y: number }[];
}

/** A stable, slightly wobbly puddle shape for this seal. */
export function sealShape(cfg: SealConfig): SealShape {
  const rnd = mulberry32(hashString(`${cfg.design}|${cfg.letter}|${cfg.color}`));
  const p = [rnd(), rnd(), rnd()].map((v) => v * Math.PI * 2);
  const outline = (t: number) =>
    1 + 0.045 * Math.sin(3 * t + p[0]) + 0.03 * Math.sin(5 * t + p[1]) + 0.015 * Math.sin(8 * t + p[2]);
  const N = 9;
  const crackPts = Array.from({ length: N }, (_, k) => ({
    x: -1.2 + (2.4 * k) / (N - 1),
    y: k === 0 || k === N - 1 ? 0 : (rnd() - 0.5) * 0.16,
  }));
  const crack = (x: number) => {
    const f = ((x + 1.2) / 2.4) * (N - 1);
    const i = Math.min(N - 2, Math.max(0, Math.floor(f)));
    const t = f - i;
    return crackPts[i].y * (1 - t) + crackPts[i + 1].y * t;
  };
  return { outline, crack, crackPts };
}

/** Wax height (seal units) without the emblem. 0 at and beyond the outline. */
export function macroHeight(shape: SealShape, x: number, y: number) {
  const r = Math.hypot(x, y);
  const Ro = shape.outline(Math.atan2(y, x));
  if (r >= Ro) return 0;
  const t = Math.max(0, (r - PLATE_R) / (Ro - PLATE_R));
  const puddle = H_PUDDLE * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.4)));
  const rim = H_RIM * Math.exp(-(((r - RIM_R) / 0.05) ** 2));
  const wall = smoothstep(PLATE_R - 0.02, PLATE_R + 0.015, r);
  return H_PLATE * (1 - wall) + (puddle + rim) * wall;
}

/** How much the plate (where the emblem is pressed) shows at radius r: 1 inside, 0 outside. */
export const plateMask = (r: number) => 1 - smoothstep(PLATE_R - 0.03, PLATE_R - 0.005, r);

// ---------------------------------------------------------------------------
// Emblem
// ---------------------------------------------------------------------------
function fontFamily() {
  if (typeof document === "undefined") return "Georgia, serif";
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-fraunces").trim();
  return v || "Georgia, serif";
}

export async function ensureSealFont() {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await document.fonts.load(`700 64px ${fontFamily()}`);
  } catch {}
}

/** Draw the design white-on-black. c = centre px, P = plate radius px. */
function drawDesign(ctx: CanvasRenderingContext2D, cfg: SealConfig, c: number, P: number) {
  ctx.save();
  ctx.translate(c, c);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const ring = () => {
    ctx.lineWidth = 0.035 * P;
    ctx.beginPath();
    ctx.arc(0, 0, 0.9 * P, 0, Math.PI * 2);
    ctx.stroke();
  };
  const letter = (scale: number, dy = 0) => {
    const txt = cfg.letter || "A";
    const size = P * scale * (txt.length > 1 ? 0.72 : 1);
    ctx.font = `700 ${size}px ${fontFamily()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const m = ctx.measureText(txt);
    const h = (m.actualBoundingBoxAscent || size * 0.7) - (m.actualBoundingBoxDescent || 0);
    const w = m.width;
    const maxW = P * 1.25;
    const k = w > maxW ? maxW / w : 1;
    ctx.save();
    ctx.scale(k, k);
    ctx.fillText(txt, 0, (h / 2 + dy) / k);
    ctx.restore();
  };
  const ellipse = (x: number, y: number, rx: number, ry: number, rot = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  };
  const sparkle = (x: number, y: number, s: number) => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const r = i % 2 ? s * 0.32 : s;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  };

  switch (cfg.design) {
    case "initial": {
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        ellipse(Math.cos(a) * 0.88 * P, Math.sin(a) * 0.88 * P, 0.03 * P, 0.03 * P);
      }
      letter(1.05);
      break;
    }
    case "laurel": {
      for (const side of [-1, 1]) {
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 2 + side * (0.35 + k * 0.29); // from the bottom up each side
          const r = 0.8 * P;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          const tang = a + (side * Math.PI) / 2;
          const off = (k % 2 ? 1 : -1) * 0.06 * P;
          ellipse(x + Math.cos(a) * off, y + Math.sin(a) * off, 0.11 * P, 0.042 * P, tang + side * (k % 2 ? 0.5 : -0.5));
        }
        ctx.lineWidth = 0.025 * P;
        ctx.beginPath();
        ctx.arc(0, 0, 0.8 * P, Math.PI / 2 + side * 0.3, Math.PI / 2 + side * 2.4, side < 0);
        ctx.stroke();
      }
      letter(0.72);
      break;
    }
    case "heart": {
      ring();
      const s = 0.68 * P;
      ctx.translate(0, -0.06 * P);
      ctx.beginPath();
      ctx.moveTo(0, s * 0.78);
      ctx.bezierCurveTo(-s * 1.15, s * 0.02, -s * 0.62, -s * 0.9, 0, -s * 0.36);
      ctx.bezierCurveTo(s * 0.62, -s * 0.9, s * 1.15, s * 0.02, 0, s * 0.78);
      ctx.fill();
      break;
    }
    case "star": {
      ring();
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 ? 0.3 * P : 0.72 * P;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + 0.03 * P);
      }
      ctx.closePath();
      ctx.lineWidth = 0.05 * P;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "flower": {
      ring();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ellipse(Math.cos(a) * 0.36 * P, Math.sin(a) * 0.36 * P, 0.3 * P, 0.15 * P, a);
      }
      ctx.fillStyle = "#000";
      ellipse(0, 0, 0.18 * P, 0.18 * P);
      ctx.fillStyle = "#fff";
      ellipse(0, 0, 0.1 * P, 0.1 * P);
      break;
    }
    case "moon": {
      ring();
      ellipse(-0.1 * P, 0.02 * P, 0.55 * P, 0.55 * P);
      ctx.fillStyle = "#000";
      ellipse(0.14 * P, -0.1 * P, 0.47 * P, 0.47 * P);
      ctx.fillStyle = "#fff";
      sparkle(0.42 * P, 0.3 * P, 0.16 * P);
      sparkle(0.22 * P, 0.58 * P, 0.09 * P);
      sparkle(0.6 * P, -0.05 * P, 0.08 * P);
      break;
    }
    case "paw": {
      ring();
      ellipse(0, 0.22 * P, 0.34 * P, 0.27 * P);
      ellipse(-0.43 * P, -0.12 * P, 0.13 * P, 0.17 * P, -0.35);
      ellipse(-0.16 * P, -0.42 * P, 0.14 * P, 0.18 * P, -0.1);
      ellipse(0.16 * P, -0.42 * P, 0.14 * P, 0.18 * P, 0.1);
      ellipse(0.43 * P, -0.12 * P, 0.13 * P, 0.17 * P, 0.35);
      break;
    }
    case "smile": {
      ring();
      ellipse(-0.26 * P, -0.2 * P, 0.085 * P, 0.14 * P);
      ellipse(0.26 * P, -0.2 * P, 0.085 * P, 0.14 * P);
      ctx.lineWidth = 0.09 * P;
      ctx.beginPath();
      ctx.arc(0, 0.02 * P, 0.44 * P, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();
      ellipse(-0.52 * P, 0.12 * P, 0.08 * P, 0.06 * P);
      ellipse(0.52 * P, 0.12 * P, 0.08 * P, 0.06 * P);
      break;
    }
  }
  ctx.restore();
}

function boxBlur(src: Float32Array, S: number, r: number) {
  const tmp = new Float32Array(S * S);
  const out = new Float32Array(S * S);
  const n = 2 * r + 1;
  for (let y = 0; y < S; y++) {
    let acc = 0;
    for (let x = -r; x <= r; x++) acc += src[y * S + Math.min(S - 1, Math.max(0, x))];
    for (let x = 0; x < S; x++) {
      tmp[y * S + x] = acc / n;
      acc += src[y * S + Math.min(S - 1, x + r + 1)] - src[y * S + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < S; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(S - 1, Math.max(0, y)) * S + x];
    for (let y = 0; y < S; y++) {
      out[y * S + x] = acc / n;
      acc += tmp[Math.min(S - 1, y + r + 1) * S + x] - tmp[Math.max(0, y - r) * S + x];
    }
  }
  return out;
}

export interface EmblemMap {
  S: number;
  /** emblem relief 0..1, row 0 = top (+y) */
  h: Float32Array;
  /** fine wax grain, small values */
  grain: Float32Array;
}

/** Rasterise the design into a height map (canvas px, row 0 at the top). */
export function emblemMap(cfg: SealConfig, S = TEX_SIZE): EmblemMap {
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, S, S);
  const pxPerUnit = S / (2 * TEX_R);
  drawDesign(ctx, cfg, S / 2, PLATE_R * pxPerUnit * 0.97);
  const img = ctx.getImageData(0, 0, S, S).data;
  const raw = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) raw[i] = img[i * 4] / 255;
  const blurR = Math.max(1, Math.round(S / 300));
  const h = boxBlur(boxBlur(raw, S, blurR), S, blurR);
  // only inside the pressed plate
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const ux = (x + 0.5) / pxPerUnit - TEX_R;
      const uy = TEX_R - (y + 0.5) / pxPerUnit;
      h[y * S + x] *= plateMask(Math.hypot(ux, uy));
    }
  }
  const rnd = mulberry32(hashString(cfg.letter + cfg.design) ^ 0x9e3779b9);
  const noise = new Float32Array(S * S);
  for (let i = 0; i < noise.length; i++) noise[i] = rnd();
  const grain = boxBlur(boxBlur(noise, S, 3), S, 2);
  for (let i = 0; i < grain.length; i++) grain[i] = (grain[i] - 0.5) * 2;
  return { S, h, grain };
}

/** Tangent-space normal map for the emblem + grain (u → +x, v → +y). */
export function emblemNormalMap(map: EmblemMap) {
  const { S, h, grain } = map;
  const data = new Uint8Array(S * S * 4);
  const unitsPerPx = (2 * TEX_R) / S;
  const k = H_EMBLEM / unitsPerPx / 2; // central difference → slope
  const g = 0.004 / unitsPerPx / 2;
  const at = (a: Float32Array, x: number, y: number) => a[Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (at(h, x + 1, y) - at(h, x - 1, y)) * k + (at(grain, x + 1, y) - at(grain, x - 1, y)) * g;
      const dyDown = (at(h, x, y + 1) - at(h, x, y - 1)) * k + (at(grain, x, y + 1) - at(grain, x, y - 1)) * g;
      const nx = -dx;
      const ny = dyDown; // v points up, rows go down
      const len = Math.hypot(nx, ny, 1);
      const row = S - 1 - y; // DataTexture row 0 = v 0 (bottom)
      const o = (row * S + x) * 4;
      data[o] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 2D preview (admin)
// ---------------------------------------------------------------------------
function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}

/** Paint a lit, top-down picture of the seal into a canvas (transparent background). */
export function renderSealPreview(canvas: HTMLCanvasElement, cfg: SealConfig, map?: EmblemMap) {
  const size = canvas.width;
  const ctx = canvas.getContext("2d")!;
  const em = map ?? emblemMap(cfg, 256);
  const shape = sealShape(cfg);
  const img = ctx.createImageData(size, size);
  const base = hexToRgb(cfg.color);
  const L = [-0.45, 0.55, 0.7];
  const ll = Math.hypot(...L);
  const l = L.map((v) => v / ll);
  const hv = [l[0], l[1], l[2] + 1];
  const hl = Math.hypot(...hv);
  const half = hv.map((v) => v / hl);
  const span = 1.18; // seal units shown from centre to edge
  const unit = (2 * span) / size;
  const emAt = (x: number, y: number) => {
    const px = ((x + TEX_R) / (2 * TEX_R)) * em.S;
    const py = ((TEX_R - y) / (2 * TEX_R)) * em.S;
    const ix = Math.min(em.S - 1, Math.max(0, Math.floor(px)));
    const iy = Math.min(em.S - 1, Math.max(0, Math.floor(py)));
    return em.h[iy * em.S + ix] * H_EMBLEM + em.grain[iy * em.S + ix] * 0.002;
  };
  const height = (x: number, y: number) => macroHeight(shape, x, y) + emAt(x, y);
  const metal = cfg.metallic;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) * unit - span;
      const y = span - (py + 0.5) * unit;
      const r = Math.hypot(x, y);
      const Ro = shape.outline(Math.atan2(y, x));
      const o = (py * size + px) * 4;
      // soft drop shadow outside the wax
      if (r >= Ro) {
        const sx = x + 0.04;
        const sy = y + 0.06;
        const sr = Math.hypot(sx, sy) - shape.outline(Math.atan2(sy, sx));
        const a = Math.max(0, 1 - Math.max(0, sr + 0.02) / 0.08) * 0.28;
        img.data[o + 3] = Math.round(a * 255);
        continue;
      }
      const e = unit;
      const dx = (height(x + e, y) - height(x - e, y)) / (2 * e);
      const dy = (height(x, y + e) - height(x, y - e)) / (2 * e);
      const nl = Math.hypot(dx, dy, 1);
      const n = [-dx / nl, -dy / nl, 1 / nl];
      const diff = Math.max(0, n[0] * l[0] + n[1] * l[1] + n[2] * l[2]);
      const spec = Math.pow(Math.max(0, n[0] * half[0] + n[1] * half[1] + n[2] * half[2]), metal ? 18 : 42);
      const edgeA = Math.min(1, (Ro - r) / unit);
      for (let c = 0; c < 3; c++) {
        const col = metal
          ? base[c] * (0.35 + 0.55 * diff) + spec * (0.35 + 0.65 * base[c]) * 0.9
          : base[c] * (0.3 + 0.75 * diff) + spec * 0.38;
        img.data[o + c] = Math.round(Math.min(1, col) * 255);
      }
      img.data[o + 3] = Math.round(edgeA * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}
