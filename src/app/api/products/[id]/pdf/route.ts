import { requireUser } from "@/server/auth";
import { ApiError, handle } from "@/server/http";
import { loadExportProduct } from "@/server/export/data";
import { buildProductPdf } from "@/server/export/pdf";

export const runtime = "nodejs";

export const GET = handle<{ id: string }>(async (_req, { params }) => {
  const user = await requireUser();
  const r = await loadExportProduct(user.id, params.id);
  if (!r) throw new ApiError(404, "Product not found");
  const pdf = await buildProductPdf(r.product, r.settings);
  const safe = r.product.nameFr.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 40) || "product";
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="report-${safe}.pdf"`, "cache-control": "no-store" } });
});
