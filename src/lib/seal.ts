/** Wax seal settings, shared by the admin form, the API and the viewer. */

export const SEAL_DESIGNS = [
  { id: "initial", name: "Initial", usesLetter: true },
  { id: "laurel", name: "Laurel initial", usesLetter: true },
  { id: "heart", name: "Heart", usesLetter: false },
  { id: "star", name: "Star", usesLetter: false },
  { id: "flower", name: "Flower", usesLetter: false },
  { id: "moon", name: "Moon & stars", usesLetter: false },
  { id: "paw", name: "Paw", usesLetter: false },
  { id: "smile", name: "Smiley", usesLetter: false },
] as const;

export type SealDesign = (typeof SEAL_DESIGNS)[number]["id"];

export const SEAL_COLORS = [
  { name: "Cherry", hex: "#b3122e", metallic: false },
  { name: "Burgundy", hex: "#6e1423", metallic: false },
  { name: "Rose", hex: "#d6577a", metallic: false },
  { name: "Peach", hex: "#e8875a", metallic: false },
  { name: "Gold", hex: "#c9a24a", metallic: true },
  { name: "Copper", hex: "#b56a3b", metallic: true },
  { name: "Sage", hex: "#7f9c6e", metallic: false },
  { name: "Forest", hex: "#2f5d3a", metallic: false },
  { name: "Navy", hex: "#22396a", metallic: false },
  { name: "Lilac", hex: "#9b80c6", metallic: false },
  { name: "Pearl", hex: "#ece4d6", metallic: true },
  { name: "Ink", hex: "#2b2a30", metallic: false },
] as const;

export interface SealConfig {
  design: SealDesign;
  /** 1–2 characters, only drawn by letter designs */
  letter: string;
  /** #rrggbb */
  color: string;
  /** shimmery metallic wax */
  metallic: boolean;
}

export const DEFAULT_SEAL: SealConfig = { design: "heart", letter: "A", color: "#b3122e", metallic: false };

export const sealUsesLetter = (d: SealDesign) => SEAL_DESIGNS.find((x) => x.id === d)?.usesLetter ?? false;

const LETTER_RE = /^[\p{L}\p{N}&]{1,2}$/u;

/** Validate untrusted input. Returns null for "no seal" or anything invalid. */
export function normalizeSeal(v: unknown): SealConfig | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const design = SEAL_DESIGNS.find((d) => d.id === o.design)?.id;
  if (!design) return null;
  const color = typeof o.color === "string" && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color.toLowerCase() : DEFAULT_SEAL.color;
  const raw = typeof o.letter === "string" ? o.letter.trim().toLocaleUpperCase() : "";
  const letter = LETTER_RE.test(raw) ? raw : DEFAULT_SEAL.letter;
  return { design, letter, color, metallic: o.metallic === true };
}
