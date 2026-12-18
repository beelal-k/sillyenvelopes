/**
 * Single source of truth for envelope / card / stamp geometry and pixel sizes.
 * Imported by the upload validator, the encoder worker, the template generator
 * and the 3D viewer. 1 world unit = 1 inch.
 */

export const SURFACES = [
  "envelope_front",
  "envelope_back",
  "flap_outside",
  "lining",
  "stamp",
  "card_front",
  "card_inside_left",
  "card_inside_right",
  "card_back",
] as const;

export type Surface = (typeof SURFACES)[number];

/** How many printed faces the card has: 2 = a flat card (front + back), 4 = a folded card. */
export type CardPages = 2 | 4;
export const CARD_PAGE_OPTIONS: readonly CardPages[] = [2, 4];
export const isCardPages = (v: unknown): v is CardPages => v === 2 || v === 4;
export const DEFAULT_CARD_PAGES: CardPages = 4;

/** The card's faces in reading order. */
export function pageSurfaces(pages: CardPages): Surface[] {
  return pages === 2 ? ["card_front", "card_back"] : ["card_front", "card_inside_left", "card_inside_right", "card_back"];
}

/** Every surface a card with this many faces needs. */
export function surfacesFor(pages: CardPages): Surface[] {
  return pages === 2 ? SURFACES.filter((s) => s !== "card_inside_left" && s !== "card_inside_right") : [...SURFACES];
}
export type FlapStyle = "square" | "pointed" | "euro" | "contour";
export type CardId = "card-5x7" | "card-6.25-square";
export type EnvelopeStyleId =
  | "A7-square-flap"
  | "A7-pointed-flap"
  | "A7-euro-flap"
  | "Square-6.5-contour-flap";

export const TIERS = [2048, 1024] as const;
export type Tier = (typeof TIERS)[number];

export interface Px {
  w: number;
  h: number;
}

export interface CardSpec {
  id: CardId;
  name: string;
  /** physical panel size in inches */
  width: number;
  height: number;
  panelPx: Px;
}

export interface EnvelopeSpec {
  id: EnvelopeStyleId;
  name: string;
  blurb: string;
  width: number;
  height: number;
  panelPx: Px;
  flap: FlapStyle;
  /** flap depth as a fraction of envelope height */
  flapDepth: number;
  flapPx: Px;
  liningPx: Px;
  card: CardId;
}

export const CARDS: Record<CardId, CardSpec> = {
  "card-5x7": {
    id: "card-5x7",
    name: "5 × 7 card (portrait)",
    width: 5,
    height: 7,
    panelPx: { w: 1463, h: 2048 },
  },
  "card-6.25-square": {
    id: "card-6.25-square",
    name: '6.25" square card',
    width: 6.25,
    height: 6.25,
    panelPx: { w: 2048, h: 2048 },
  },
};

function env(
  id: EnvelopeStyleId,
  name: string,
  blurb: string,
  width: number,
  height: number,
  flap: FlapStyle,
  flapDepth: number,
  card: CardId,
): EnvelopeSpec {
  const panelPx = { w: 2048, h: Math.round((2048 * height) / width) };
  const flapH = Math.round(flapDepth * panelPx.h);
  return {
    id,
    name,
    blurb,
    width,
    height,
    panelPx,
    flap,
    flapDepth,
    flapPx: { w: 2048, h: flapH },
    liningPx: { w: 2048, h: flapH + Math.round(0.45 * panelPx.h) },
    card,
  };
}

export const ENVELOPES: Record<EnvelopeStyleId, EnvelopeSpec> = {
  "A7-square-flap": env("A7-square-flap", "A7 · Square flap", "Tidy & classic", 7.25, 5.25, "square", 0.32, "card-5x7"),
  "A7-pointed-flap": env("A7-pointed-flap", "A7 · Pointed (baronial)", "Fancy-pants pointy", 7.25, 5.25, "pointed", 0.55, "card-5x7"),
  "A7-euro-flap": env("A7-euro-flap", "A7 · Euro flap", "Soft & swoopy", 7.25, 5.25, "euro", 0.66, "card-5x7"),
  "Square-6.5-contour-flap": env("Square-6.5-contour-flap", '6.5" Square · Contour', "Chunky little square", 6.5, 6.5, "contour", 0.5, "card-6.25-square"),
};

export const ENVELOPE_IDS = Object.keys(ENVELOPES) as EnvelopeStyleId[];

export function isEnvelopeStyle(v: unknown): v is EnvelopeStyleId {
  return typeof v === "string" && v in ENVELOPES;
}

export const STAMP = {
  width: 1.0,
  height: 1.2,
  px: { w: 900, h: 1080 } as Px,
  perfRadiusPx: 22,
  perfCountTopBottom: 15,
  perfCountSides: 18,
  /** inset from top & right edges of the envelope, as a fraction of envelope width */
  insetFrac: 0.06,
};

export const SURFACE_LABELS: Record<Surface, string> = {
  envelope_front: "Envelope front",
  envelope_back: "Envelope back",
  flap_outside: "Flap (outside)",
  lining: "Lining",
  stamp: "Stamp",
  card_front: "Card front",
  card_inside_left: "Card inside left",
  card_inside_right: "Card inside right",
  card_back: "Card back",
};

/** Template file names inside public/templates/{styleId}/ */
export const SURFACE_FILE_INDEX: Record<Surface, number> = {
  envelope_front: 1,
  envelope_back: 2,
  flap_outside: 3,
  lining: 4,
  stamp: 5,
  card_front: 6,
  card_inside_left: 7,
  card_inside_right: 8,
  card_back: 9,
};

export function templateFileName(s: Surface) {
  return `${SURFACE_FILE_INDEX[s]}_${s}.png`;
}

/** Required pixel size of a surface at the 2048 tier. */
export function surfacePx(styleId: EnvelopeStyleId, surface: Surface): Px {
  const e = ENVELOPES[styleId];
  const c = CARDS[e.card];
  switch (surface) {
    case "envelope_front":
    case "envelope_back":
      return e.panelPx;
    case "flap_outside":
      return e.flapPx;
    case "lining":
      return e.liningPx;
    case "stamp":
      return STAMP.px;
    default:
      return c.panelPx;
  }
}

/** Half-size (1024 tier) dimensions. */
export function tierPx(px: Px, tier: Tier): Px {
  if (tier === 2048) return px;
  return { w: Math.round(px.w / 2), h: Math.round(px.h / 2) };
}

// ---------------------------------------------------------------------------
// Flap shapes (§5.2). Pixel space of the flap canvas: hinge on top edge y=0,
// flap hanging down to y=fh. Returned as a list of commands so it can be fed
// to SVG, Canvas2D, or THREE.Shape.
// ---------------------------------------------------------------------------

export type PathCmd =
  | { c: "M" | "L"; x: number; y: number }
  | { c: "Q"; cx: number; cy: number; x: number; y: number }
  | { c: "Z" };

export function flapPath(style: FlapStyle, W: number, fh: number): PathCmd[] {
  switch (style) {
    case "square": {
      const b = 0.045 * W;
      const r = 0.03 * W;
      return [
        { c: "M", x: 0, y: 0 },
        { c: "L", x: W, y: 0 },
        { c: "L", x: W - b, y: fh - r },
        { c: "Q", cx: W - b - 0.2 * r, cy: fh, x: W - b - r, y: fh },
        { c: "L", x: b + r, y: fh },
        { c: "Q", cx: b + 0.2 * r, cy: fh, x: b, y: fh - r },
        { c: "Z" },
      ];
    }
    case "pointed": {
      const s = 0.06 * fh;
      return [
        { c: "M", x: 0, y: 0 },
        { c: "L", x: W, y: 0 },
        { c: "L", x: 0.985 * W, y: s },
        { c: "L", x: W / 2, y: fh },
        { c: "L", x: 0.015 * W, y: s },
        { c: "Z" },
      ];
    }
    case "euro": {
      const r = 0.09 * W;
      return [
        { c: "M", x: 0, y: 0 },
        { c: "L", x: W, y: 0 },
        { c: "Q", cx: 0.93 * W, cy: 0.25 * fh, x: W / 2 + 1.1 * r, y: fh - 0.55 * r },
        { c: "Q", cx: W / 2, cy: fh + 0.15 * r, x: W / 2 - 1.1 * r, y: fh - 0.55 * r },
        { c: "Q", cx: 0.07 * W, cy: 0.25 * fh, x: 0, y: 0 },
        { c: "Z" },
      ];
    }
    case "contour": {
      const t = 0.1 * W;
      return [
        { c: "M", x: 0, y: 0 },
        { c: "L", x: W, y: 0 },
        { c: "L", x: W / 2 + t, y: fh },
        { c: "L", x: W / 2 - t, y: fh },
        { c: "Z" },
      ];
    }
  }
}

export function pathToSvg(cmds: PathCmd[]): string {
  return cmds
    .map((p) => {
      if (p.c === "Z") return "Z";
      if (p.c === "Q") return `Q${r2(p.cx)},${r2(p.cy)} ${r2(p.x)},${r2(p.y)}`;
      return `${p.c}${r2(p.x)},${r2(p.y)}`;
    })
    .join(" ");
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Flatten a path into a polygon (for hit-testing / cut-outs). */
export function flattenPath(cmds: PathCmd[], segs = 16): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  let cx = 0;
  let cy = 0;
  for (const p of cmds) {
    if (p.c === "M" || p.c === "L") {
      pts.push({ x: p.x, y: p.y });
      cx = p.x;
      cy = p.y;
    } else if (p.c === "Q") {
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const a = (1 - t) * (1 - t);
        const b = 2 * (1 - t) * t;
        const c = t * t;
        pts.push({ x: a * cx + b * p.cx + c * p.x, y: a * cy + b * p.cy + c * p.y });
      }
      cx = p.x;
      cy = p.y;
    }
  }
  // drop duplicate closing point
  const f = pts[0];
  const l = pts[pts.length - 1];
  if (pts.length > 1 && Math.abs(f.x - l.x) < 1e-6 && Math.abs(f.y - l.y) < 1e-6) pts.pop();
  return pts;
}

/**
 * The pocket opening cut into the back panel, in flap pixel space (hinge y=0).
 * It sits strictly inside the closed flap's outline, so the closed flap always
 * hides it, and never deeper than the lining's pocket wall.
 */
export function pocketCutout(spec: EnvelopeSpec): { x: number; y: number }[] {
  const W = spec.flapPx.w;
  const fh = spec.flapPx.h;
  const maxDepth = 0.42 * spec.panelPx.h;
  const poly = flattenPath(flapPath(spec.flap, W, fh), 20);
  return poly.map((p) => ({
    x: W / 2 + (p.x - W / 2) * 0.93,
    y: Math.min(p.y * 0.88, maxDepth),
  }));
}

/** Matching rules for "drop all files at once". */
export function guessSurface(fileName: string): Surface | null {
  const n = fileName.toLowerCase().replace(/\.[a-z0-9]+$/, "");
  for (const s of SURFACES) {
    if (n === s || n.endsWith(`_${s}`) || n.includes(s)) return s;
  }
  const has = (...w: string[]) => w.every((x) => n.includes(x));
  if (has("stamp")) return "stamp";
  if (has("lining") || has("liner")) return "lining";
  if (has("flap")) return "flap_outside";
  if (has("envelope", "front") || has("env", "front")) return "envelope_front";
  if (has("envelope", "back") || has("env", "back")) return "envelope_back";
  if (has("inside", "left")) return "card_inside_left";
  if (has("inside", "right")) return "card_inside_right";
  if (has("card", "front") || has("cover")) return "card_front";
  if (has("card", "back")) return "card_back";
  return null;
}
