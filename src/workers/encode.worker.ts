/// <reference lib="webworker" />
/**
 * decode → validate size → (Lanczos resize) → lossless WebP @template size + @half size
 * (+ og.jpg link preview for the envelope front). Runs off the main thread.
 */
import decodePng from "@jsquash/png/decode";
import decodeWebp from "@jsquash/webp/decode";
import decodeJpeg from "@jsquash/jpeg/decode";
import encodeWebp from "@jsquash/webp/encode";
import resize from "@jsquash/resize";

export interface EncodeRequest {
  id: number;
  buffer: ArrayBuffer;
  expected: { w: number; h: number };
  label: string;
  og?: { bg: string };
}

export type EncodeResponse =
  | {
      id: number;
      ok: true;
      status: "valid" | "resized";
      notice?: string;
      warning?: string;
      source: { w: number; h: number; format: string };
      full: ArrayBuffer;
      half: ArrayBuffer;
      og?: ArrayBuffer;
      ms: number;
    }
  | { id: number; ok: false; error: string };

type Fmt = "png" | "webp" | "jpeg";

function sniff(buf: ArrayBuffer): Fmt | null {
  const b = new Uint8Array(buf.slice(0, 12));
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  return null;
}

// Lossless. `exact` keeps RGB under fully transparent pixels so decoded output
// is pixel-identical to the source. `quality` is the compression effort here.
const LOSSLESS = { lossless: 1, exact: 1, quality: 60, method: 4 } as const;

async function encodeLossless(img: ImageData) {
  return encodeWebp(img, LOSSLESS);
}

async function makeOg(img: ImageData, bg: string): Promise<ArrayBuffer> {
  const W = 1200;
  const H = 630;
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const pad = 36;
  const s = Math.min((W - pad * 2) / img.width, (H - pad * 2) / img.height);
  const w = Math.round(img.width * s);
  const h = Math.round(img.height * s);
  const small = await resize(img, { width: w, height: h, method: "lanczos3", fitMethod: "stretch", premultiply: true, linearRGB: true });
  const bmp = await createImageBitmap(small);
  ctx.save();
  ctx.shadowColor = "rgba(58,44,39,0.28)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  ctx.translate(W / 2, H / 2);
  ctx.rotate((-2 * Math.PI) / 180);
  ctx.drawImage(bmp, -w / 2, -h / 2);
  ctx.restore();
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  return blob.arrayBuffer();
}

/** Background pictures: lossy WebP, long edge ≤ 2560, plus the average colour. */
export interface BgRequest {
  id: number;
  kind: "bg";
  buffer: ArrayBuffer;
}
export type BgResponse =
  | { id: number; ok: true; webp: ArrayBuffer; color: string; w: number; h: number; ms: number }
  | { id: number; ok: false; error: string };

const BG_MAX = 2560;

async function encodeBg({ id, buffer }: BgRequest): Promise<BgResponse> {
  const t0 = performance.now();
  const fmt = sniff(buffer);
  if (!fmt) throw new Error("Please use a PNG, WebP or JPEG picture.");
  let img: ImageData = fmt === "png" ? await decodePng(buffer) : fmt === "webp" ? await decodeWebp(buffer) : await decodeJpeg(buffer);
  const s = Math.min(1, BG_MAX / Math.max(img.width, img.height));
  if (s < 1) {
    img = await resize(img, { width: Math.round(img.width * s), height: Math.round(img.height * s), method: "lanczos3", fitMethod: "stretch", premultiply: true, linearRGB: true });
  }
  // average colour from a tiny copy (shown while the picture loads)
  const tiny = await resize(img, { width: 16, height: 16, method: "triangle", fitMethod: "stretch", premultiply: true, linearRGB: false });
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < tiny.data.length; i += 4) {
    r += tiny.data[i];
    g += tiny.data[i + 1];
    b += tiny.data[i + 2];
  }
  const n = tiny.data.length / 4;
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, "0");
  const webp = await encodeWebp(img, { quality: 82, method: 4 });
  return { id, ok: true, webp, color: `#${hex(r)}${hex(g)}${hex(b)}`, w: img.width, h: img.height, ms: Math.round(performance.now() - t0) };
}

self.onmessage = async (e: MessageEvent<EncodeRequest | BgRequest>) => {
  if ("kind" in e.data && e.data.kind === "bg") {
    const req = e.data;
    try {
      const res = await encodeBg(req);
      (self as unknown as DedicatedWorkerGlobalScope).postMessage(res, res.ok ? [res.webp] : []);
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id: req.id, ok: false, error } satisfies BgResponse);
    }
    return;
  }
  const { id, buffer, expected, label, og } = e.data as EncodeRequest;
  const t0 = performance.now();
  try {
    const fmt = sniff(buffer);
    if (!fmt) throw new Error(`${label}: please use PNG (best), WebP or JPEG.`);
    let img: ImageData =
      fmt === "png" ? await decodePng(buffer) : fmt === "webp" ? await decodeWebp(buffer) : await decodeJpeg(buffer);
    const source = { w: img.width, h: img.height, format: fmt };
    let status: "valid" | "resized" = "valid";
    let notice: string | undefined;

    if (img.width !== expected.w || img.height !== expected.h) {
      const ar = img.width / img.height;
      const want = expected.w / expected.h;
      if (Math.abs(ar / want - 1) <= 0.005) {
        img = await resize(img, { width: expected.w, height: expected.h, method: "lanczos3", fitMethod: "stretch", premultiply: true, linearRGB: true });
        status = "resized";
        notice = `Resized from ${source.w} × ${source.h} to ${expected.w} × ${expected.h}.`;
      } else {
        throw new Error(
          `${label} must be ${expected.w} × ${expected.h} px. Yours is ${source.w} × ${source.h}. Use the template.`,
        );
      }
    }

    const full = await encodeLossless(img);
    const halfImg = await resize(img, {
      width: Math.round(expected.w / 2),
      height: Math.round(expected.h / 2),
      method: "lanczos3",
      fitMethod: "stretch",
      premultiply: true,
      linearRGB: true,
    });
    const half = await encodeLossless(halfImg);
    const ogBuf = og ? await makeOg(img, og.bg) : undefined;

    const res: EncodeResponse = {
      id,
      ok: true,
      status,
      notice,
      warning: fmt === "jpeg" ? "JPEG has already lost quality. Export PNG if you can." : undefined,
      source,
      full,
      half,
      og: ogBuf,
      ms: Math.round(performance.now() - t0),
    };
    const transfer = [full, half, ...(ogBuf ? [ogBuf] : [])];
    (self as unknown as DedicatedWorkerGlobalScope).postMessage(res, transfer);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, ok: false, error: msg } satisfies EncodeResponse);
  }
};
