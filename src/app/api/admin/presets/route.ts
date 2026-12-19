import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { copyObject, getCardById, insertPreset, mapLimit, newId, presetFolder, removeFolder } from "@/lib/store";
import { cloneDesign } from "@/lib/design";

/** Save a finished card's design as a preset (copies its files). */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;
  let body: { cardId?: unknown; name?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const card = typeof body.cardId === "string" ? await getCardById(body.cardId) : null;
  if (!card || card.status !== "ready") return NextResponse.json({ error: "Card not found" }, { status: 404 });
  const name = (typeof body.name === "string" ? body.name.trim().slice(0, 80) : "") || card.title || "Untitled preset";

  const id = newId();
  const { next, copies } = cloneDesign(card, presetFolder(id));
  try {
    await mapLimit(copies, 6, ([a, b]) => copyObject(a, b));
  } catch (e) {
    await removeFolder(presetFolder(id)).catch(() => {});
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't copy files" }, { status: 500 });
  }
  await insertPreset({ ...next, id, name, created_at: new Date().toISOString() });
  return NextResponse.json({ id, name });
}
