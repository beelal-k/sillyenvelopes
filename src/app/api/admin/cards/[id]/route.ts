import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { deleteCardRow, getCardById, removeFolder, signUpload, updateCard } from "@/lib/store";
import { planDesign, type DesignBody } from "@/lib/design";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Edit a card. The change is stored as `pending` and only goes live in
 * finalize, once its new files have arrived, so the link never breaks.
 */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const card = await getCardById(id);
  if (!card) return NextResponse.json({ error: "Card not found" }, { status: 404 });
  if (card.status !== "ready") return NextResponse.json({ error: "This card never finished uploading. Delete it and make a new one." }, { status: 409 });

  let body: DesignBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const plan = planDesign(body, card, id, true);
  if ("error" in plan) return NextResponse.json({ error: plan.error }, { status: 400 });
  if (plan.copies.length) return NextResponse.json({ error: "Unexpected copy" }, { status: 500 });

  await updateCard(id, { pending: plan.next });
  const uploads = await Promise.all(plan.uploads.map(async (u) => ({ key: u.key, ...(await signUpload(u.path)) })));
  return NextResponse.json({ id, slug: card.slug, uploads });
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const card = await getCardById(id);
  if (!card) return NextResponse.json({ error: "Card not found" }, { status: 404 });
  await removeFolder(id);
  await deleteCardRow(id);
  return NextResponse.json({ ok: true });
}
