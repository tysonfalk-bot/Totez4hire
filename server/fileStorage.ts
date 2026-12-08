// Local-disk file storage for photos (replaces Replit object storage).
// On Railway, mount a volume and set UPLOAD_DIR to a path inside it (e.g. /data/uploads).
import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "image/gif"]);

export type Visibility = "public" | "private";
export interface FileMeta {
  id: string;
  owner: string | null;
  mime: string;
  size: number;
  visibility: Visibility;
  toteId?: string | null;
  createdAt: string;
}

const ID_RE = /^[0-9a-f-]{36}$/;
export const URL_PREFIX = "/objects/uploads/";

export async function ensureUploadDir() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

export async function saveUpload(buf: Buffer, mime: string, owner: string | null, visibility: Visibility): Promise<FileMeta> {
  await ensureUploadDir();
  const id = randomUUID();
  const meta: FileMeta = { id, owner, mime, size: buf.length, visibility, createdAt: new Date().toISOString() };
  await fs.writeFile(path.join(UPLOAD_DIR, id), buf);
  await fs.writeFile(path.join(UPLOAD_DIR, id + ".json"), JSON.stringify(meta));
  return meta;
}

/** Accepts "/objects/uploads/<id>" or a full URL ending in it; returns the id or null. */
export function idFromUrl(url: string): string | null {
  if (typeof url !== "string") return null;
  const i = url.indexOf(URL_PREFIX);
  if (i === -1) return null;
  const id = url.slice(i + URL_PREFIX.length).split(/[?#]/)[0];
  return ID_RE.test(id) ? id : null;
}

export async function getMeta(id: string): Promise<FileMeta | null> {
  if (!ID_RE.test(id)) return null;
  try {
    return JSON.parse(await fs.readFile(path.join(UPLOAD_DIR, id + ".json"), "utf8"));
  } catch {
    return null;
  }
}

export async function setMeta(meta: FileMeta) {
  await fs.writeFile(path.join(UPLOAD_DIR, meta.id + ".json"), JSON.stringify(meta));
}

export async function readFileBuffer(id: string): Promise<Buffer> {
  if (!ID_RE.test(id)) throw new Error("Invalid file id");
  return fs.readFile(path.join(UPLOAD_DIR, id));
}

export function filePath(id: string): string {
  if (!ID_RE.test(id)) throw new Error("Invalid file id");
  return path.join(UPLOAD_DIR, id);
}
