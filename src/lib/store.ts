import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { env, hasSupabase, sessionKey } from "./env";
import type { Surface } from "./templates";

export const BUCKET = "cards";
export const CACHE_SECONDS = 60 * 60 * 24 * 365;

export type AssetMap = Partial<Record<Surface, { "2048": string; "1024": string }>> & { og?: string };

export interface CardRow {
  id: string;
  slug: string;
  title: string | null;
  envelope_style: string;
  card_size: string;
  status: "uploading" | "ready";
  assets: AssetMap;
  audio_path: string | null;
  audio_volume: number;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------
let _sb: SupabaseClient | null = null;
function sb() {
  if (!_sb) {
    _sb = createClient(env.supabaseUrl, env.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return _sb;
}

// ---------------------------------------------------------------------------
// Local fallback (dev only): JSON file + files on disk under .data/
// ---------------------------------------------------------------------------
const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "cards.json");
export const LOCAL_STORAGE_DIR = path.join(DATA_DIR, "storage");

async function readLocal(): Promise<CardRow[]> {
  try {
    return JSON.parse(await fs.readFile(DB_FILE, "utf8"));
  } catch {
    return [];
  }
}
async function writeLocal(rows: CardRow[]) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(rows, null, 2));
}

export function localSig(objectPath: string, exp: number) {
  return createHmac("sha256", Buffer.from(sessionKey())).update(`${objectPath}:${exp}`).digest("base64url");
}
export function checkLocalSig(objectPath: string, exp: number, sig: string) {
  if (!exp || Date.now() > exp) return false;
  const a = Buffer.from(localSig(objectPath, exp));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function safeLocalPath(objectPath: string) {
  const p = path.normalize(path.join(LOCAL_STORAGE_DIR, objectPath));
  if (!p.startsWith(LOCAL_STORAGE_DIR + path.sep)) throw new Error("bad path");
  return p;
}

// ---------------------------------------------------------------------------
// DB API
// ---------------------------------------------------------------------------
export async function insertCard(row: Omit<CardRow, "id" | "created_at" | "status">): Promise<CardRow> {
  if (hasSupabase()) {
    const { data, error } = await sb().from("cards").insert({ ...row, status: "uploading" }).select().single();
    if (error) throw error;
    return data as CardRow;
  }
  const rows = await readLocal();
  const full: CardRow = { ...row, id: randomUUID(), status: "uploading", created_at: new Date().toISOString() };
  rows.push(full);
  await writeLocal(rows);
  return full;
}

export async function updateCard(id: string, patch: Partial<CardRow>) {
  if (hasSupabase()) {
    const { error } = await sb().from("cards").update(patch).eq("id", id);
    if (error) throw error;
    return;
  }
  const rows = await readLocal();
  const i = rows.findIndex((r) => r.id === id);
  if (i >= 0) rows[i] = { ...rows[i], ...patch };
  await writeLocal(rows);
}

export async function getCardById(id: string): Promise<CardRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (hasSupabase()) {
    const { data, error } = await sb().from("cards").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data as CardRow | null;
  }
  return (await readLocal()).find((r) => r.id === id) ?? null;
}

export async function getReadyCardBySlug(slug: string): Promise<CardRow | null> {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(slug)) return null;
  if (hasSupabase()) {
    const { data, error } = await sb().from("cards").select("*").eq("slug", slug).eq("status", "ready").maybeSingle();
    if (error) throw error;
    return data as CardRow | null;
  }
  return (await readLocal()).find((r) => r.slug === slug && r.status === "ready") ?? null;
}

export async function listCards(): Promise<CardRow[]> {
  if (hasSupabase()) {
    const { data, error } = await sb().from("cards").select("*").order("created_at", { ascending: false }).limit(500);
    if (error) throw error;
    return data as CardRow[];
  }
  return (await readLocal()).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function deleteCardRow(id: string) {
  if (hasSupabase()) {
    const { error } = await sb().from("cards").delete().eq("id", id);
    if (error) throw error;
    return;
  }
  await writeLocal((await readLocal()).filter((r) => r.id !== id));
}

export async function heartbeat() {
  if (hasSupabase()) {
    const { error } = await sb().from("app_heartbeat").upsert({ id: 1, pinged_at: new Date().toISOString() });
    if (error) throw error;
  }
}

// ---------------------------------------------------------------------------
// Storage API
// ---------------------------------------------------------------------------
export interface UploadTarget {
  path: string;
  url: string;
}

export async function signUpload(objectPath: string): Promise<UploadTarget> {
  if (hasSupabase()) {
    const { data, error } = await sb().storage.from(BUCKET).createSignedUploadUrl(objectPath, { upsert: true });
    if (error) throw error;
    return { path: objectPath, url: data.signedUrl };
  }
  const exp = Date.now() + 2 * 60 * 60 * 1000;
  const q = new URLSearchParams({ exp: String(exp), sig: localSig(objectPath, exp) });
  return { path: objectPath, url: `/api/dev-storage/${objectPath}?${q}` };
}

/** File names directly inside a card's folder. */
export async function listFolder(folder: string): Promise<{ name: string; size: number }[]> {
  if (hasSupabase()) {
    const { data, error } = await sb().storage.from(BUCKET).list(folder, { limit: 100 });
    if (error) throw error;
    return (data ?? []).map((o) => ({ name: o.name, size: Number((o.metadata as { size?: number } | null)?.size ?? 0) }));
  }
  try {
    const dir = safeLocalPath(folder);
    const names = await fs.readdir(dir);
    return Promise.all(names.map(async (name) => ({ name, size: (await fs.stat(path.join(dir, name))).size })));
  } catch {
    return [];
  }
}

export async function removeFolder(folder: string) {
  if (hasSupabase()) {
    const files = await listFolder(folder);
    if (files.length) {
      const { error } = await sb().storage.from(BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
      if (error) throw error;
    }
    return;
  }
  await fs.rm(safeLocalPath(folder), { recursive: true, force: true });
}

export function publicUrl(objectPath: string) {
  if (hasSupabase()) return `${env.supabaseUrl}/storage/v1/object/public/${BUCKET}/${objectPath}`;
  return `/api/dev-storage/${objectPath}`;
}
