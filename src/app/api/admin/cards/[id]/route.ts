import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { deleteCardRow, getCardById, removeFolder } from "@/lib/store";

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const card = await getCardById(id);
  if (!card) return NextResponse.json({ error: "Card not found" }, { status: 404 });
  await removeFolder(id);
  await deleteCardRow(id);
  return NextResponse.json({ ok: true });
}
