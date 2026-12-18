import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { cardPagesOf, requiredObjects } from "@/lib/cards";
import { getCardById, listFolder, updateCard } from "@/lib/store";
import { env } from "@/lib/env";

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const card = await getCardById(id);
  if (!card) return NextResponse.json({ error: "Card not found" }, { status: 404 });

  const present = new Map((await listFolder(id)).map((f) => [f.name, f.size]));
  const need = requiredObjects(cardPagesOf(card));
  if (card.audio_path) need.push(card.audio_path.split("/").pop()!);
  const missing = need.filter((n) => !present.has(n));
  if (missing.length) {
    return NextResponse.json({ error: `Some files didn't arrive: ${missing.join(", ")}`, missing }, { status: 409 });
  }
  await updateCard(id, { status: "ready" });
  return NextResponse.json({ slug: card.slug, url: `${env.siteUrl}/c/${card.slug}` });
}
