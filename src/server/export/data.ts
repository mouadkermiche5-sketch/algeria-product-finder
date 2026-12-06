import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { buildWhere } from "../services/products";
import { evaluate } from "../services/scoring-sync";
import { getSettings } from "../services/settings";
import type { ListQuery } from "@/lib/validation";

export const MAX_EXPORT_ROWS = 5000;

const include = { category: true, signals: true, aiReports: { orderBy: { createdAt: "desc" as const }, take: 1 } } satisfies Prisma.ProductInclude;
export type ExportProduct = Prisma.ProductGetPayload<{ include: typeof include }> & { evaluation: ReturnType<typeof evaluate> };

export async function loadExportProducts(ownerId: string, q: Partial<ListQuery>) {
  const settings = await getSettings(ownerId);
  const products = await prisma.product.findMany({
    where: buildWhere(ownerId, q),
    include,
    orderBy: [{ score: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
    take: MAX_EXPORT_ROWS,
  });
  const rows: ExportProduct[] = products.map((p) => ({ ...p, evaluation: evaluate(p, settings.usdToDzd) }));
  return { rows, settings };
}

export async function loadExportProduct(ownerId: string, id: string): Promise<{ product: ExportProduct; settings: Awaited<ReturnType<typeof getSettings>> } | null> {
  const settings = await getSettings(ownerId);
  const p = await prisma.product.findFirst({ where: { id, ownerId }, include });
  if (!p) return null;
  return { product: { ...p, evaluation: evaluate(p, settings.usdToDzd) }, settings };
}
