import "server-only";
import { NextResponse } from "next/server";
import { isAdmin } from "./session";

export async function requireAdmin(): Promise<NextResponse | null> {
  if (await isAdmin()) return null;
  return NextResponse.json({ error: "Not signed in" }, { status: 401 });
}
