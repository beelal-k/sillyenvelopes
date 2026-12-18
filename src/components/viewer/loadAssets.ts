import * as THREE from "three";
import { SURFACES, STAMP, type Surface } from "@/lib/templates";
import type { SealConfig } from "@/lib/seal";
import { emblemMap, emblemNormalMap, ensureSealFont } from "./sealArt";

export interface LoadedAssets {
  /** only the surfaces this card has (a 2-face card has no inside pages) */
  textures: Partial<Record<Surface, THREE.Texture>>;
  perfMask: THREE.Texture;
  liningTint: THREE.Color;
  paperTint: THREE.Color;
  cardTint: THREE.Color;
  /** wax seal emblem normal map (only when the card has a seal) */
  sealNormal: THREE.Texture | null;
  dispose: () => void;
}

/** fetch with byte progress; falls back gracefully when Content-Length is missing */
async function fetchWithProgress(url: string, onBytes: (loaded: number, total: number) => void, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`);
  const total = Number(res.headers.get("content-length")) || 0;
  if (!res.body) {
    const b = await res.blob();
    onBytes(b.size, b.size);
    return b;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onBytes(loaded, total);
  }
  onBytes(loaded, loaded);
  return new Blob(chunks as BlobPart[], { type: res.headers.get("content-type") ?? undefined });
}

/** Decode off the main thread into an ImageBitmap already flipped for WebGL. */
async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, {
    imageOrientation: "flipY",
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
}

function averageColor(bitmap: ImageBitmap, region?: { y0: number; y1: number }): THREE.Color {
  const w = 24;
  const h = 24;
  const canvas = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) return new THREE.Color("#f3ede4");
  // bitmap is flipped (flipY); region is given in un-flipped image fractions
  const sy = region ? (1 - region.y1) * bitmap.height : 0;
  const sh = region ? (region.y1 - region.y0) * bitmap.height : bitmap.height;
  ctx.drawImage(bitmap, 0, sy, bitmap.width, sh, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
  }
  if (!n) return new THREE.Color("#f3ede4");
  return new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
}

/** Procedural perforation mask (§5.4): white stamp with circles punched on the edges. */
export function makePerforationMask(): THREE.Texture {
  // build at half resolution: it's a soft mask, and keeps GPU memory down
  const scale = 0.5;
  const W = STAMP.px.w * scale;
  const H = STAMP.px.h * scale;
  const r = STAMP.perfRadiusPx * scale;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#000";
  ctx.beginPath();
  for (let i = 0; i < STAMP.perfCountTopBottom; i++) {
    const x = ((i + 0.5) * W) / STAMP.perfCountTopBottom;
    ctx.moveTo(x + r, 0); ctx.arc(x, 0, r, 0, Math.PI * 2);
    ctx.moveTo(x + r, H); ctx.arc(x, H, r, 0, Math.PI * 2);
  }
  for (let j = 0; j < STAMP.perfCountSides; j++) {
    const y = ((j + 0.5) * H) / STAMP.perfCountSides;
    ctx.moveTo(r, y); ctx.arc(0, y, r, 0, Math.PI * 2);
    ctx.moveTo(W + r, y); ctx.arc(W, y, r, 0, Math.PI * 2);
  }
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

export async function loadAssets(
  urls: Partial<Record<Surface, string>>,
  onProgress: (frac: number) => void,
  liningHingeFrac: number,
  signal?: AbortSignal,
  seal?: SealConfig | null,
): Promise<LoadedAssets> {
  const list = SURFACES.filter((s) => !!urls[s]);
  const loaded: Record<string, number> = {};
  const totals: Record<string, number> = {};
  const report = () => {
    let l = 0;
    let t = 0;
    for (const s of list) {
      const tot = totals[s] || 0;
      // unknown size → count as equal weight
      if (!tot) {
        t += 1;
        l += loaded[s] ? 0.5 : 0;
      } else {
        t += 1;
        l += Math.min(1, (loaded[s] || 0) / tot);
      }
    }
    onProgress(t ? l / t : 0);
  };

  const bitmaps = await Promise.all(
    list.map(async (s) => {
      const blob = await fetchWithProgress(urls[s]!, (l, t) => {
        loaded[s] = l;
        totals[s] = t;
        report();
      }, signal);
      return [s, await decode(blob)] as const;
    }),
  );

  const textures: Partial<Record<Surface, THREE.Texture>> = {};
  let liningTint = new THREE.Color("#f3ede4");
  let paperTint = new THREE.Color("#f6f1ea");
  let cardTint = new THREE.Color("#fbf8f3");
  for (const [s, bmp] of bitmaps) {
    const t = new THREE.Texture(bmp);
    t.flipY = false; // already flipped by createImageBitmap
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    textures[s] = t;
    if (s === "lining") liningTint = averageColor(bmp, { y0: liningHingeFrac, y1: 1 });
    if (s === "envelope_front") paperTint = averageColor(bmp);
    if (s === "card_back") cardTint = averageColor(bmp);
  }
  const perfMask = makePerforationMask();
  let sealNormal: THREE.Texture | null = null;
  if (seal) {
    await ensureSealFont();
    sealNormal = emblemNormalMap(emblemMap(seal));
  }

  return {
    textures,
    perfMask,
    liningTint,
    paperTint,
    cardTint,
    sealNormal,
    dispose: () => {
      for (const t of Object.values(textures)) {
        const img = t.image as ImageBitmap | undefined;
        t.dispose();
        img?.close?.();
      }
      perfMask.dispose();
      sealNormal?.dispose();
    },
  };
}
