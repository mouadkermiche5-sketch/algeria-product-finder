import { z } from "zod";
import { requireUser } from "@/server/auth";
import { ApiError, handle, parseQuery } from "@/server/http";
import { listQuerySchema } from "@/lib/validation";
import { loadExportProducts } from "@/server/export/data";
import { buildCsv, buildXlsx } from "@/server/export/tabular";
import { buildListPdf } from "@/server/export/pdf";
import { STATUS_LABEL } from "@/lib/constants";

export const runtime = "nodejs";

const schema = listQuerySchema.partial().extend({ format: z.enum(["csv", "xlsx", "pdf"]) });

export const GET = handle(async (req) => {
  const user = await requireUser();
  const q = parseQuery(req, schema);
  const { rows, settings } = await loadExportProducts(user.id, q);
  if (rows.length === 0 && q.format !== "pdf") throw new ApiError(404, "No products match the current filters");
  const stamp = new Date().toISOString().slice(0, 10);
  const headers = (type: string, ext: string) => ({ "content-type": type, "content-disposition": `attachment; filename="products-${stamp}.${ext}"`, "cache-control": "no-store" });

  if (q.format === "csv") return new Response(buildCsv(rows), { headers: headers("text/csv; charset=utf-8", "csv") });
  if (q.format === "xlsx") {
    const buf = await buildXlsx(rows, settings);
    return new Response(new Uint8Array(buf), { headers: headers("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx") });
  }
  const bits = [q.status && `status: ${STATUS_LABEL[q.status]}`, q.q && `search: "${q.q}"`, q.seasonality && `season: ${q.seasonality.toLowerCase()}`].filter(Boolean);
  const pdf = await buildListPdf(rows, { ...settings, filterNote: bits.length ? bits.join(", ") : "all products" });
  return new Response(new Uint8Array(pdf), { headers: headers("application/pdf", "pdf") });
});
