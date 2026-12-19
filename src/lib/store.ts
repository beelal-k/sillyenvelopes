import "server-only";
import { AwsClient } from "aws4fetch";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { env, hasR2, r2Endpoint, sessionKey } from "./env";
import type { Surface } from "./templates";
import type { SealConfig } from "./seal";
import type { BackgroundConfig } from "./background";

export const CACHE_SECONDS = 60 * 60 * 24 * 365;

export type AssetMap = Partial<Record<Surface, { "2048": string; "1024": string }>> & { og?: string };

/** Everything that makes up a design: shared by cards and presets. */
export interface DesignFields {
  title: string | null;
  envelope_style: string;
  card_size: string;
  assets: AssetMap;
  audio_path: string | null;
  /** original file name of the song, for display */
  audio_name?: string | null;
  audio_volume: number;
  /** wax seal; missing on cards made before seals existed */
  seal?: SealConfig | null;
  /** 2 = flat card, 4 = folded (missing on older cards → 4) */
  card_pages?: 2 | 4;
  /** page background; null/missing = the default */
  background?: BackgroundConfig | null;
}

export interface CardRow extends DesignFields {
  id: string;
  slug: string;
  status: "uploading" | "ready";
  /** an edit whose files are still uploading; applied by finalize */
  pending?: DesignFields | null;
  created_at: string;
}

export interface PresetRow extends DesignFields {
  id: string;
  name: string;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Cloudflare R2 (S3 API). No database: everything lives in the bucket.
//   {id}/...            card assets (public)
//   meta/{id}.json      the card record
//   slugs/{slug}.json   {"id": "..."}  (slug -> id pointer)
// ---------------------------------------------------------------------------
let _aws: AwsClient | null = null;
function aws() {
  if (!_aws) {
    _aws = new AwsClient({
      accessKeyId: env.r2AccessKeyId,
      secretAccessKey: env.r2SecretAccessKey,
      service: "s3",
      region: "auto",
      retries: 3,
    });
  }
  return _aws;
}

const encKey = (key: string) => key.split("/").map(encodeURIComponent).join("/");
const objUrl = (key: string) => `${r2Endpoint()}/${env.r2Bucket}/${encKey(key)}`;

async function r2(key: string, init: RequestInit = {}) {
  const res = await aws().fetch(objUrl(key), { cache: "no-store", ...init });
  if (!res.ok && res.status !== 404) {
    throw new Error(`R2 ${init.method || "GET"} ${key} failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  }
  return res;
}

async function r2GetJson<T>(key: string): Promise<T | null> {
  const res = await r2(key);
  if (res.status === 404) return null;
  return (await res.json()) as T;
}

async function r2PutJson(key: string, value: unknown) {
  await r2(key, {
    method: "PUT",
    body: JSON.stringify(value),
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

async function r2Delete(key: string) {
  await r2(key, { method: "DELETE" });
}

const xmlDecode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** ListObjectsV2 over a prefix, following continuation tokens. */
async function r2List(prefix: string): Promise<{ key: string; size: number }[]> {
  const out: { key: string; size: number }[] = [];
  let token: string | null = null;
  do {
    const q = new URLSearchParams({ "list-type": "2", prefix, "max-keys": "1000" });
    if (token) q.set("continuation-token", token);
    const res = await aws().fetch(`${r2Endpoint()}/${env.r2Bucket}?${q}`, { cache: "no-store" });
    const xml = await res.text();
    if (!res.ok) throw new Error(`R2 list ${prefix} failed: ${res.status} ${xml.slice(0, 300)}`);
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = /<Key>([\s\S]*?)<\/Key>/.exec(m[1])?.[1];
      const size = /<Size>(\d+)<\/Size>/.exec(m[1])?.[1];
      if (key) out.push({ key: xmlDecode(key), size: Number(size ?? 0) });
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
      ? xmlDecode(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1] ?? "") || null
      : null;
  } while (token);
  return out;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const n = i++;
        out[n] = await fn(items[n]);
      }
    }),
  );
  return out;
}

const metaKey = (id: string) => `meta/${id}.json`;
const presetKey = (id: string) => `preset-meta/${id}.json`;
export const presetFolder = (id: string) => `presets/${id}`;
const slugKey = (slug: string) => `slugs/${slug}.json`;

// ---------------------------------------------------------------------------
// Local fallback (dev only): JSON file + files on disk under .data/
// ---------------------------------------------------------------------------
const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "cards.json");
const PRESET_FILE = path.join(DATA_DIR, "presets.json");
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

async function readLocalPresets(): Promise<PresetRow[]> {
  try {
    return JSON.parse(await fs.readFile(PRESET_FILE, "utf8"));
  } catch {
    return [];
  }
}
async function writeLocalPresets(rows: PresetRow[]) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(PRESET_FILE, JSON.stringify(rows, null, 2));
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
// Card records
// ---------------------------------------------------------------------------
export const newId = () => randomUUID();
export const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function insertCard(row: Omit<CardRow, "id" | "created_at" | "status"> & { id?: string }): Promise<CardRow> {
  const full: CardRow = { ...row, id: row.id ?? randomUUID(), status: "uploading", created_at: new Date().toISOString() };
  if (hasR2()) {
    await r2PutJson(metaKey(full.id), full);
    await r2PutJson(slugKey(full.slug), { id: full.id });
    return full;
  }
  const rows = await readLocal();
  rows.push(full);
  await writeLocal(rows);
  return full;
}

export async function updateCard(id: string, patch: Partial<CardRow>) {
  if (hasR2()) {
    const cur = await r2GetJson<CardRow>(metaKey(id));
    if (cur) await r2PutJson(metaKey(id), { ...cur, ...patch, id: cur.id, slug: cur.slug });
    return;
  }
  const rows = await readLocal();
  const i = rows.findIndex((r) => r.id === id);
  if (i >= 0) rows[i] = { ...rows[i], ...patch };
  await writeLocal(rows);
}

export async function getCardById(id: string): Promise<CardRow | null> {
  if (!isId(id)) return null;
  if (hasR2()) return r2GetJson<CardRow>(metaKey(id));
  return (await readLocal()).find((r) => r.id === id) ?? null;
}

export async function getReadyCardBySlug(slug: string): Promise<CardRow | null> {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(slug)) return null;
  if (hasR2()) {
    const ptr = await r2GetJson<{ id: string }>(slugKey(slug));
    if (!ptr) return null;
    const card = await getCardById(ptr.id);
    return card && card.slug === slug && card.status === "ready" ? card : null;
  }
  return (await readLocal()).find((r) => r.slug === slug && r.status === "ready") ?? null;
}

export async function listCards(): Promise<CardRow[]> {
  const rows = hasR2()
    ? (await mapLimit((await r2List("meta/")).slice(0, 500), 8, (o) => r2GetJson<CardRow>(o.key))).filter(
        (r): r is CardRow => !!r,
      )
    : await readLocal();
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function deleteCardRow(id: string) {
  if (hasR2()) {
    const cur = await r2GetJson<CardRow>(metaKey(id));
    if (cur) await r2Delete(slugKey(cur.slug));
    await r2Delete(metaKey(id));
    return;
  }
  await writeLocal((await readLocal()).filter((r) => r.id !== id));
}

// ---------------------------------------------------------------------------
// Presets (saved designs). Files live under presets/{id}/
// ---------------------------------------------------------------------------
export async function insertPreset(row: PresetRow) {
  if (hasR2()) return r2PutJson(presetKey(row.id), row);
  const rows = await readLocalPresets();
  rows.push(row);
  await writeLocalPresets(rows);
}

export async function getPreset(id: string): Promise<PresetRow | null> {
  if (!isId(id)) return null;
  if (hasR2()) return r2GetJson<PresetRow>(presetKey(id));
  return (await readLocalPresets()).find((r) => r.id === id) ?? null;
}

export async function listPresets(): Promise<PresetRow[]> {
  const rows = hasR2()
    ? (await mapLimit((await r2List("preset-meta/")).slice(0, 500), 8, (o) => r2GetJson<PresetRow>(o.key))).filter(
        (r): r is PresetRow => !!r,
      )
    : await readLocalPresets();
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function deletePreset(id: string) {
  await removeFolder(presetFolder(id));
  if (hasR2()) return r2Delete(presetKey(id));
  await writeLocalPresets((await readLocalPresets()).filter((r) => r.id !== id));
}

// ---------------------------------------------------------------------------
// Card files
// ---------------------------------------------------------------------------
export interface UploadTarget {
  path: string;
  url: string;
}

/** A presigned PUT URL the browser uploads to directly (valid 2 hours). */
export async function signUpload(objectPath: string): Promise<UploadTarget> {
  if (hasR2()) {
    const url = new URL(objUrl(objectPath));
    url.searchParams.set("X-Amz-Expires", String(2 * 60 * 60));
    const signed = await aws().sign(url.toString(), { method: "PUT", aws: { signQuery: true } });
    return { path: objectPath, url: signed.url };
  }
  const exp = Date.now() + 2 * 60 * 60 * 1000;
  const q = new URLSearchParams({ exp: String(exp), sig: localSig(objectPath, exp) });
  return { path: objectPath, url: `/api/dev-storage/${objectPath}?${q}` };
}

/** File names directly inside a card's folder. */
export async function listFolder(folder: string): Promise<{ name: string; size: number }[]> {
  if (hasR2()) {
    return (await r2List(`${folder}/`))
      .map((o) => ({ name: o.key.slice(folder.length + 1), size: o.size }))
      .filter((o) => o.name && !o.name.includes("/"));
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
  if (hasR2()) {
    const objs = await r2List(`${folder}/`);
    await mapLimit(objs, 8, (o) => r2Delete(o.key));
    return;
  }
  await fs.rm(safeLocalPath(folder), { recursive: true, force: true });
}

/** Server-side copy inside the bucket (no download/upload through us). */
export async function copyObject(src: string, dst: string) {
  if (src === dst) return;
  if (hasR2()) {
    const res = await r2(dst, {
      method: "PUT",
      headers: { "x-amz-copy-source": `/${env.r2Bucket}/${encKey(src)}` },
    });
    if (res.status === 404) throw new Error(`Can't copy ${src}: it doesn't exist`);
    return;
  }
  const to = safeLocalPath(dst);
  await fs.mkdir(path.dirname(to), { recursive: true });
  await fs.copyFile(safeLocalPath(src), to);
}

export async function removeObject(key: string) {
  if (hasR2()) return r2Delete(key);
  await fs.rm(safeLocalPath(key), { force: true });
}

export { mapLimit };

export function publicUrl(objectPath: string) {
  if (hasR2()) return `${env.r2PublicUrl}/${encKey(objectPath)}`;
  return `/api/dev-storage/${objectPath}`;
}
