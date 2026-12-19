import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { deletePreset, getPreset } from "@/lib/store";

/** Delete a preset. Cards made from it keep working: they have their own copies. */
export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!(await getPreset(id))) return NextResponse.json({ error: "Preset not found" }, { status: 404 });
  await deletePreset(id);
  return NextResponse.json({ ok: true });
}
