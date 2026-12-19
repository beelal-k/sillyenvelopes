import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { getCardById, listFolder, mapLimit, removeObject, updateCard } from "@/lib/store";
import { designPaths } from "@/lib/design";
import { env } from "@/lib/env";

/** Check every file arrived, then make the card (or its pending edit) live. */
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const card = await getCardById(id);
  if (!card) return NextResponse.json({ error: "Card not found" }, { status: 404 });

  const next = card.pending ?? card;
  const present = new Set((await listFolder(id)).map((f) => `${id}/${f.name}`));
  const need = designPaths(next);
  const missing = need.filter((p) => !present.has(p));
  if (missing.length) {
    return NextResponse.json({ error: `Some files didn't arrive: ${missing.map((p) => p.slice(id.length + 1)).join(", ")}`, missing }, { status: 409 });
  }
  if (card.pending) await updateCard(id, { ...card.pending, pending: null, status: "ready" });
  else await updateCard(id, { status: "ready" });

  // tidy up files the card no longer uses (replaced artwork, old song, old background)
  const used = new Set(need);
  await mapLimit([...present].filter((p) => !used.has(p)), 6, (p) => removeObject(p)).catch(() => {});

  return NextResponse.json({ slug: card.slug, url: `${env.siteUrl}/c/${card.slug}` });
}
