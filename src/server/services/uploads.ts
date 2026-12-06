import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ApiError } from "../http";

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
// Runtime-configured directory outside the bundle on purpose (a Docker volume in production).
const dir = () => path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "./data/uploads");
export const UPLOAD_NAME = /^[a-f0-9-]{36}\.(jpg|png|webp)$/;

/** Detect type from magic bytes — never trust the client's content-type or filename. */
export function sniffImage(b: Buffer): { ext: "jpg" | "png" | "webp"; mime: string } | null {
  if (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", mime: "image/png" };
  if (b.length > 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return { ext: "webp", mime: "image/webp" };
  return null;
}

export async function saveImage(file: File) {
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(413, "Image too large (max 3 MB)");
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = sniffImage(buf);
  if (!kind) throw new ApiError(415, "Only JPEG, PNG or WebP images are accepted");
  await mkdir(dir(), { recursive: true });
  const name = `${randomUUID()}.${kind.ext}`;
  await writeFile(path.join(/*turbopackIgnore: true*/ dir(), name), buf);
  return { url: `/api/uploads/${name}` };
}

export async function readImage(name: string) {
  if (!UPLOAD_NAME.test(name)) throw new ApiError(404, "Not found");
  try {
    const buf = await readFile(path.join(/*turbopackIgnore: true*/ dir(), name));
    const kind = sniffImage(buf);
    if (!kind) throw new ApiError(404, "Not found");
    return { buf, mime: kind.mime };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(404, "Not found");
  }
}
