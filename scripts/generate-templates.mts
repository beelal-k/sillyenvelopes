/**
 * Generates the artist templates into public/templates/ from src/lib/templates.ts
 * (so geometry and pixel sizes can never drift apart), plus templates.json and
 * envelope-templates.zip.
 *
 *   node scripts/generate-templates.mts
 */
import sharp from "sharp";
import { mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import {
  ENVELOPES,
  CARDS,
  STAMP,
  SURFACES,
  flapPath,
  pathToSvg,
  pocketCutout,
  surfacePx,
  templateFileName,
  SURFACE_LABELS,
  type EnvelopeSpec,
  type Surface,
} from "../src/lib/templates.ts";

const OUT = path.resolve("public/templates");
const FONT = "DejaVu Sans, Inter, sans-serif";

const PALETTE: Record<Surface, [string, string]> = {
  envelope_front: ["#fde2d6", "#e9805f"],
  envelope_back: ["#e4ecfb", "#5f7fd9"],
  flap_outside: ["#e2f4e7", "#3f9c63"],
  lining: ["#f7e3f6", "#b35ab0"],
  stamp: ["#fff4cc", "#c99a12"],
  card_front: ["#ffe7ea", "#d6546a"],
  card_inside_left: ["#e3f6f7", "#2f9aa3"],
  card_inside_right: ["#efe8fb", "#7b5bd0"],
  card_back: ["#f2efe7", "#8c7a52"],
};

function hatch(id: string) {
  return `<pattern id="${id}" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="28" height="28" fill="#cfcac2"/><line x1="0" y1="0" x2="0" y2="28" stroke="#b3ada3" stroke-width="10"/></pattern>`;
}

function grid(w: number, h: number, stroke: string) {
  return `<pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse">
     <path d="M64 0 L0 0 0 64" fill="none" stroke="${stroke}" stroke-opacity="0.18" stroke-width="2"/></pattern>
     <rect width="${w}" height="${h}" fill="url(#grid)"/>`;
}

function corners(w: number, h: number, ink: string) {
  const s = Math.round(Math.min(w, h) * 0.035);
  const t = (x: number, y: number, a: string, label: string) =>
    `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${s}" font-weight="700" fill="${ink}" text-anchor="${a}">${label}</text>`;
  const m = s * 0.8;
  return (
    t(m, m + s, "start", "TL") +
    t(w - m, m + s, "end", "TR") +
    t(m, h - m, "start", "BL") +
    t(w - m, h - m, "end", "BR")
  );
}

function title(w: number, y: number, text: string, sub: string, ink: string, size?: number) {
  const fs = size ?? Math.round(w * 0.055);
  return `<text x="${w / 2}" y="${y}" font-family="${FONT}" font-size="${fs}" font-weight="700" fill="${ink}" text-anchor="middle">${text}</text>
  <text x="${w / 2}" y="${y + fs * 0.9}" font-family="${FONT}" font-size="${Math.round(fs * 0.45)}" fill="${ink}" fill-opacity="0.8" text-anchor="middle">${sub}</text>`;
}

function arrowUp(x: number, y: number, size: number, ink: string) {
  return `<g transform="translate(${x},${y})" fill="${ink}" fill-opacity="0.7">
    <path d="M0,${-size} L${size * 0.6},0 L${size * 0.2},0 L${size * 0.2},${size} L${-size * 0.2},${size} L${-size * 0.2},0 L${-size * 0.6},0 Z"/>
    <text x="0" y="${size * 1.7}" font-family="${FONT}" font-size="${size * 0.5}" font-weight="700" text-anchor="middle">TOP</text></g>`;
}

function svgDoc(w: number, h: number, body: string, defs = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}${hatch("never")}</defs>${body}</svg>`;
}

function neverLabel(x: number, y: number, size: number) {
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="700" fill="#7d776d" text-anchor="middle">NEVER VISIBLE</text>`;
}

function sizeTag(w: number, h: number) {
  return `${w} × ${h} px`;
}

function envelopeFront(e: EnvelopeSpec) {
  const { w, h } = e.panelPx;
  const [bg, ink] = PALETTE.envelope_front;
  const ppi = w / e.width;
  const sw = STAMP.width * ppi;
  const sh = STAMP.height * ppi;
  const inset = STAMP.insetFrac * w;
  const sx = w - inset - sw;
  const sy = inset;
  const lines = [0.55, 0.65, 0.75]
    .map((f) => `<line x1="${w * 0.3}" y1="${h * f}" x2="${w * 0.75}" y2="${h * f}" stroke="${ink}" stroke-opacity="0.35" stroke-width="6" stroke-linecap="round"/>`)
    .join("");
  return svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${bg}"/>${grid(w, h, ink)}
    <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" fill="none" stroke="${ink}" stroke-width="6" stroke-dasharray="24 14"/>
    <text x="${sx + sw / 2}" y="${sy + sh / 2}" font-family="${FONT}" font-size="34" fill="${ink}" text-anchor="middle">stamp sits here</text>
    ${lines}
    ${title(w, h * 0.36, "ENVELOPE FRONT", `${e.name} · ${sizeTag(w, h)} · address side`, ink)}
    ${arrowUp(w * 0.1, h * 0.4, 70, ink)}
    ${corners(w, h, ink)}`,
  );
}

function envelopeBack(e: EnvelopeSpec) {
  const { w, h } = e.panelPx;
  const [bg, ink] = PALETTE.envelope_back;
  const flap = pathToSvg(flapPath(e.flap, w, e.flapPx.h));
  const cut = pocketCutout(e)
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  const cutDepth = Math.max(...pocketCutout(e).map((p) => p.y));
  return svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${bg}"/>${grid(w, h, ink)}
    <path d="${flap}" fill="${ink}" fill-opacity="0.08" stroke="${ink}" stroke-width="5" stroke-dasharray="20 12"/>
    <path d="${cut} Z" fill="url(#never)" stroke="#7d776d" stroke-width="4"/>
    ${neverLabel(w / 2, cutDepth * 0.45, 56)}
    <text x="${w / 2}" y="${cutDepth * 0.45 + 50}" font-family="${FONT}" font-size="30" fill="#7d776d" text-anchor="middle">(pocket opening, cut out)</text>
    <text x="${w * 0.5}" y="${e.flapPx.h + 44}" font-family="${FONT}" font-size="30" fill="${ink}" text-anchor="middle">dashed = flap outline · that strip only shows once the flap is open</text>
    ${title(w, e.flapPx.h + (h - e.flapPx.h) * 0.45, "ENVELOPE BACK", `${e.name} · ${sizeTag(w, h)} · as seen from behind`, ink)}
    ${arrowUp(w * 0.1, h * 0.75, 70, ink)}
    ${corners(w, h, ink)}`,
  );
}

function flapOutside(e: EnvelopeSpec) {
  const { w, h } = e.flapPx;
  const [bg, ink] = PALETTE.flap_outside;
  const flap = pathToSvg(flapPath(e.flap, w, h));
  return svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="url(#never)"/>
    <path d="${flap}" fill="${bg}" stroke="${ink}" stroke-width="6"/>
    <line x1="0" y1="4" x2="${w}" y2="4" stroke="${ink}" stroke-width="8" stroke-dasharray="30 16"/>
    <text x="${w / 2}" y="60" font-family="${FONT}" font-size="34" fill="${ink}" text-anchor="middle">▲ HINGE (fold line) ▲</text>
    ${title(w, Math.min(h * 0.45, 260), "FLAP · OUTSIDE", `${sizeTag(w, h)} · points down when closed`, ink, Math.round(Math.min(90, h * 0.16)))}
    <text x="${w * 0.08}" y="${h * 0.9}" font-family="${FONT}" font-size="30" fill="#7d776d">grey = never visible</text>`,
  );
}

function lining(e: EnvelopeSpec) {
  const { w, h } = e.liningPx;
  const fh = e.flapPx.h;
  const [bg, ink] = PALETTE.lining;
  // flap inside: same outline flipped vertically, hinge at y = fh, pointing UP
  const flipped = flapPath(e.flap, w, fh).map((p) => {
    if (p.c === "Z") return p;
    if (p.c === "Q") return { ...p, cy: fh - p.cy, y: fh - p.y };
    return { ...p, y: fh - p.y };
  });
  const cut = pocketCutout(e)
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${(fh + p.y).toFixed(1)}`)
    .join(" ");
  // One continuous design: it shows on the open flap (above the hinge) and
  // carries on down the pocket wall (seen through the opening). Faint guides only.
  return svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${bg}"/>
    ${grid(w, h, ink)}
    <path d="${pathToSvg(flipped)}" fill="none" stroke="${ink}" stroke-opacity="0.45" stroke-width="4" stroke-dasharray="6 14" stroke-linecap="round"/>
    <path d="${cut} Z" fill="none" stroke="${ink}" stroke-opacity="0.45" stroke-width="4" stroke-dasharray="6 14" stroke-linecap="round"/>
    <line x1="0" y1="${fh}" x2="${w}" y2="${fh}" stroke="${ink}" stroke-opacity="0.3" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round"/>
    <text x="${w - 30}" y="${fh - 16}" font-family="${FONT}" font-size="26" fill="${ink}" fill-opacity="0.6" text-anchor="end">hinge</text>
    ${title(w, fh * 0.6, "LINING", `${sizeTag(w, h)} · one design, fill it all · dotted lines are only guides`, ink, 110)}`,
  );
}

function stamp() {
  const { w, h } = STAMP.px;
  const [bg, ink] = PALETTE.stamp;
  const r = STAMP.perfRadiusPx;
  let holes = "";
  for (let i = 0; i < STAMP.perfCountTopBottom; i++) {
    const x = ((i + 0.5) * w) / STAMP.perfCountTopBottom;
    holes += `<circle cx="${x}" cy="0" r="${r}"/><circle cx="${x}" cy="${h}" r="${r}"/>`;
  }
  for (let j = 0; j < STAMP.perfCountSides; j++) {
    const y = ((j + 0.5) * h) / STAMP.perfCountSides;
    holes += `<circle cx="0" cy="${y}" r="${r}"/><circle cx="${w}" cy="${y}" r="${r}"/>`;
  }
  return svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${bg}"/>${grid(w, h, ink)}
    <rect x="60" y="60" width="${w - 120}" height="${h - 120}" fill="none" stroke="${ink}" stroke-width="5" stroke-dasharray="18 12"/>
    ${title(w, h * 0.45, "STAMP", `${sizeTag(w, h)} · fill it all`, ink, 120)}
    ${arrowUp(w / 2, h * 0.7, 60, ink)}
    <g fill="#ffffff" fill-opacity="0.85" stroke="${ink}" stroke-opacity="0.4" stroke-width="2">${holes}</g>
    ${corners(w, h, ink)}`,
  );
}

function cardPanel(surface: Surface, cardName: string, w: number, h: number) {
  const [bg, ink] = PALETTE[surface];
  const foldLeft = surface === "card_front" || surface === "card_inside_right";
  const fx = foldLeft ? 6 : w - 6;
  const txt = foldLeft ? 60 : w - 60;
  return svgDoc(
    w,
    h,
    `<rect width="${w}" height="${h}" fill="${bg}"/>${grid(w, h, ink)}
    <line x1="${fx}" y1="0" x2="${fx}" y2="${h}" stroke="${ink}" stroke-width="12" stroke-dasharray="40 20"/>
    <text transform="translate(${txt},${h / 2}) rotate(-90)" font-family="${FONT}" font-size="44" font-weight="700" fill="${ink}" text-anchor="middle">FOLD</text>
    ${title(w, h * 0.42, SURFACE_LABELS[surface].toUpperCase(), `${cardName} · ${sizeTag(w, h)} · fold on ${foldLeft ? "left" : "right"}`, ink, Math.round(w * 0.065))}
    ${arrowUp(w / 2, h * 0.68, 80, ink)}
    ${corners(w, h, ink)}`,
  );
}

async function render(svg: string, file: string) {
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(file);
}

async function main() {
  if (existsSync(OUT)) rmSync(OUT, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const manifest: Record<string, unknown> = { unit: "inch", envelopes: {}, cards: CARDS, stamp: STAMP };
  for (const e of Object.values(ENVELOPES)) {
    const dir = path.join(OUT, e.id);
    mkdirSync(dir, { recursive: true });
    const card = CARDS[e.card];
    const files: Record<string, { file: string; w: number; h: number }> = {};
    for (const s of SURFACES) {
      let svg: string;
      switch (s) {
        case "envelope_front": svg = envelopeFront(e); break;
        case "envelope_back": svg = envelopeBack(e); break;
        case "flap_outside": svg = flapOutside(e); break;
        case "lining": svg = lining(e); break;
        case "stamp": svg = stamp(); break;
        default: svg = cardPanel(s, card.name, card.panelPx.w, card.panelPx.h);
      }
      const px = surfacePx(e.id, s);
      const file = templateFileName(s);
      await render(svg, path.join(dir, file));
      const meta = await sharp(path.join(dir, file)).metadata();
      if (meta.width !== px.w || meta.height !== px.h) {
        throw new Error(`${e.id}/${file}: ${meta.width}x${meta.height} != ${px.w}x${px.h}`);
      }
      files[s] = { file, w: px.w, h: px.h };
    }
    (manifest.envelopes as Record<string, unknown>)[e.id] = {
      name: e.name,
      size_in: [e.width, e.height],
      flap: e.flap,
      flapDepth: e.flapDepth,
      flapSvgPath: pathToSvg(flapPath(e.flap, e.flapPx.w, e.flapPx.h)),
      card: e.card,
      files,
    };
    console.log("✓", e.id);
  }
  writeFileSync(path.join(OUT, "templates.json"), JSON.stringify(manifest, null, 2));
  execFileSync("zip", ["-r", "-q", "envelope-templates.zip", ".", "-x", "envelope-templates.zip"], { cwd: OUT });
  console.log("✓ envelope-templates.zip");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
