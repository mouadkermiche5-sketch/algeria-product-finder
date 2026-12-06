import { handle } from "@/server/http";
import { readImage } from "@/server/services/uploads";

export const runtime = "nodejs";

export const GET = handle<{ name: string }>(async (_req, { params }) => {
  const { buf, mime } = await readImage(params.name);
  return new Response(new Uint8Array(buf), { headers: { "content-type": mime, "x-content-type-options": "nosniff", "cache-control": "public, max-age=31536000, immutable", "content-security-policy": "default-src 'none'" } });
});
