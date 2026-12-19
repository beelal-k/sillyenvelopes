import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { copyObject, insertCard, mapLimit, newId, removeFolder, signUpload } from "@/lib/store";
import { newSlug } from "@/lib/slug";
import { planDesign, type DesignBody } from "@/lib/design";
import { loadSource } from "@/lib/designSource";

/** Create a card: returns signed upload URLs for the new files. Kept files are copied here. */
export async function POST(req: NextRequest) {
  const denied = await requireAdmin();
  if (denied) return denied;

  let body: DesignBody & { source?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad JSON" }, { status: 400 });
  }
  const from = await loadSource(body.source);
  if (from && "error" in from) return NextResponse.json({ error: from.error }, { status: 400 });

  const id = newId();
  const plan = planDesign(body, from, id, false);
  if ("error" in plan) return NextResponse.json({ error: plan.error }, { status: 400 });

  try {
    await mapLimit(plan.copies, 6, ([a, b]) => copyObject(a, b));
  } catch (e) {
    await removeFolder(id).catch(() => {});
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't copy files" }, { status: 500 });
  }
  const row = await insertCard({ id, slug: newSlug(), ...plan.next });
  const uploads = await Promise.all(plan.uploads.map(async (u) => ({ key: u.key, ...(await signUpload(u.path)) })));
  return NextResponse.json({ id, slug: row.slug, uploads });
}
