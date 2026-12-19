import "server-only";
import { getCardById, getPreset, type DesignFields } from "./store";

/** The design a new card starts from: a saved preset, or another card. */
export async function loadSource(src: unknown): Promise<DesignFields | null | { error: string }> {
  if (!src) return null;
  const s = src as { kind?: string; id?: string };
  if (typeof s.id !== "string") return { error: "Bad source" };
  if (s.kind === "preset") return (await getPreset(s.id)) ?? { error: "That preset is gone" };
  if (s.kind === "card") {
    const c = await getCardById(s.id);
    return c && c.status === "ready" ? c : { error: "That card is gone" };
  }
  return { error: "Bad source" };
}
