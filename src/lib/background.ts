/** Page background behind the envelope, per card (and per preset). */

import { DEFAULT_BG } from "./config";

export type BackgroundConfig =
  | { kind: "colors"; from: string; to: string }
  /** path = object key in storage; color = average colour, shown while the image loads */
  | { kind: "image"; path: string; color: string };

export const BG_PRESETS: { name: string; from: string; to: string }[] = [
  { name: "Oat milk", from: DEFAULT_BG[0], to: DEFAULT_BG[1] },
  { name: "Strawberry", from: "#ffe3ea", to: "#f7b6c8" },
  { name: "Butter", from: "#fff6d8", to: "#f6dc8f" },
  { name: "Mint", from: "#e3f6ec", to: "#a9dcc3" },
  { name: "Lilac", from: "#efe8fb", to: "#c9b6ec" },
  { name: "Sky", from: "#e4f1fb", to: "#a9cdee" },
  { name: "Peach", from: "#ffeadb", to: "#f6b994" },
  { name: "Midnight", from: "#34375a", to: "#16172b" },
];

const HEX = /^#[0-9a-f]{6}$/i;

/** Validate untrusted input. `folder` is where an image must live (the card's or preset's folder). */
export function normalizeBackground(v: unknown, folder?: string): BackgroundConfig | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.kind === "colors" && typeof o.from === "string" && typeof o.to === "string" && HEX.test(o.from) && HEX.test(o.to)) {
    return { kind: "colors", from: o.from.toLowerCase(), to: o.to.toLowerCase() };
  }
  if (o.kind === "image" && typeof o.path === "string") {
    if (folder && !new RegExp(`^${folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/bg-[A-Za-z0-9_-]{4,40}\\.webp$`).test(o.path)) return null;
    const color = typeof o.color === "string" && HEX.test(o.color) ? o.color.toLowerCase() : DEFAULT_BG[0];
    return { kind: "image", path: o.path, color };
  }
  return null;
}

/** What the viewer needs: colours, or an image URL plus a fallback colour. */
export type ViewerBackground = { kind: "colors"; from: string; to: string } | { kind: "image"; url: string; color: string };

/** Relative luminance 0..1 of a hex colour (for picking light/dark doodles). */
export function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** CSS `background` value for a viewer background (null → default gradient). */
export function backgroundCss(b: ViewerBackground | null | undefined): string {
  if (b?.kind === "image") return `${b.color} url("${b.url.replace(/"/g, "%22")}") center / cover no-repeat`;
  const [from, to] = b?.kind === "colors" ? [b.from, b.to] : DEFAULT_BG;
  return `radial-gradient(120% 90% at 50% 20%, ${from} 0%, ${to} 100%)`;
}

/** The two colours used for the loading screen and other flat fills. */
export function backgroundPair(b: ViewerBackground | null | undefined): [string, string] {
  if (b?.kind === "image") return [b.color, b.color];
  return b?.kind === "colors" ? [b.from, b.to] : [DEFAULT_BG[0], DEFAULT_BG[1]];
}
