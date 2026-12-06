import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { ApiError } from "../http";
import type { ListQuery, ProductCreateInput, ProductUpdateInput, SignalInput } from "@/lib/validation";
import { evaluate, syncScore } from "./scoring-sync";
import { getSettings } from "./settings";

const listSelect = {
  id: true, nameFr: true, nameAr: true, imageUrl: true, status: true, seasonality: true, solvesProblem: true,
  chinaPriceUsd: true, sellingPriceDzd: true, netProfitDzd: true, netMarginPct: true, score: true, scoreCoverage: true,
  updatedAt: true, createdAt: true, category: { select: { id: true, name: true, nameAr: true } },
} satisfies Prisma.ProductSelect;

export function buildWhere(ownerId: string, q: Partial<ListQuery>): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = { ownerId };
  if (q.q) {
    where.OR = [
      { nameFr: { contains: q.q, mode: "insensitive" } },
      { nameAr: { contains: q.q, mode: "insensitive" } },
      { supplierName: { contains: q.q, mode: "insensitive" } },
      { tags: { has: q.q.toLowerCase() } },
    ];
  }
  if (q.categoryId) where.categoryId = q.categoryId === "none" ? null : q.categoryId;
  if (q.status) where.status = q.status;
  if (q.seasonality) where.seasonality = q.seasonality;
  if (q.solvesProblem) where.solvesProblem = q.solvesProblem === "true";
  if (q.minScore !== undefined || q.maxScore !== undefined) {
    where.score = { gte: q.minScore ?? 0, lte: q.maxScore ?? 100 };
  }
  return where;
}

function orderBy(q: Pick<ListQuery, "sort" | "dir">): Prisma.ProductOrderByWithRelationInput[] {
  const d = q.dir;
  switch (q.sort) {
    case "score": return [{ score: { sort: d, nulls: "last" } }, { updatedAt: "desc" }];
    case "margin": return [{ netMarginPct: { sort: d, nulls: "last" } }, { updatedAt: "desc" }];
    case "profit": return [{ netProfitDzd: { sort: d, nulls: "last" } }, { updatedAt: "desc" }];
    case "name": return [{ nameFr: d }];
    case "created": return [{ createdAt: d }];
    default: return [{ updatedAt: d }];
  }
}

export async function listProducts(ownerId: string, q: ListQuery) {
  const where = buildWhere(ownerId, q);
  const [items, total] = await Promise.all([
    prisma.product.findMany({ where, orderBy: orderBy(q), skip: (q.page - 1) * q.pageSize, take: q.pageSize, select: listSelect }),
    prisma.product.count({ where }),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize, pages: Math.max(1, Math.ceil(total / q.pageSize)) };
}

async function assertCategory(ownerId: string, categoryId?: string | null) {
  if (!categoryId) return;
  const c = await prisma.category.findFirst({ where: { id: categoryId, ownerId }, select: { id: true } });
  if (!c) throw new ApiError(400, "Unknown category");
}

function toData(input: ProductCreateInput | ProductUpdateInput) {
  const { categoryId, fieldSources, ...rest } = input;
  const data: Prisma.ProductUncheckedUpdateInput = { ...rest };
  if (categoryId !== undefined) data.categoryId = categoryId;
  if (fieldSources !== undefined) {
    // Persist only AI-sourced fields; absence means "entered by you".
    data.fieldSources = Object.fromEntries(Object.entries(fieldSources).filter(([, v]) => v === "AI_ESTIMATE"));
  }
  return data;
}

export async function createProduct(ownerId: string, input: ProductCreateInput) {
  await assertCategory(ownerId, input.categoryId);
  const p = await prisma.product.create({ data: { ...(toData(input) as Prisma.ProductUncheckedCreateInput), ownerId, nameFr: input.nameFr }, select: { id: true } });
  await syncScore(p.id);
  return getProduct(ownerId, p.id);
}

export async function updateProduct(ownerId: string, id: string, input: ProductUpdateInput) {
  await assertCategory(ownerId, input.categoryId);
  const r = await prisma.product.updateMany({ where: { id, ownerId }, data: toData(input) as Prisma.ProductUncheckedUpdateManyInput });
  if (r.count === 0) throw new ApiError(404, "Product not found");
  await syncScore(id);
  return getProduct(ownerId, id);
}

export async function deleteProduct(ownerId: string, id: string) {
  const r = await prisma.product.deleteMany({ where: { id, ownerId } });
  if (r.count === 0) throw new ApiError(404, "Product not found");
}

export async function getProduct(ownerId: string, id: string) {
  const p = await prisma.product.findFirst({
    where: { id, ownerId },
    include: { signals: true, category: true, aiReports: { orderBy: { createdAt: "desc" }, take: 10 } },
  });
  if (!p) throw new ApiError(404, "Product not found");
  const settings = await getSettings(ownerId);
  const { score, profit } = evaluate(p, settings.usdToDzd);
  return { ...p, evaluation: { score, profit, usdToDzd: settings.usdToDzd, rateConfirmed: settings.rateConfirmed } };
}

export async function putSignals(ownerId: string, productId: string, signals: SignalInput[]) {
  const owned = await prisma.product.findFirst({ where: { id: productId, ownerId }, select: { id: true } });
  if (!owned) throw new ApiError(404, "Product not found");
  await prisma.$transaction(
    signals.map((s) =>
      prisma.productSignal.upsert({
        where: { productId_kind: { productId, kind: s.kind } },
        update: { rating: s.rating, source: s.source, evidence: s.evidence ?? null, evidenceUrl: s.evidenceUrl ?? null },
        create: { productId, kind: s.kind, rating: s.rating, source: s.source, evidence: s.evidence ?? null, evidenceUrl: s.evidenceUrl ?? null },
      }),
    ),
  );
  await syncScore(productId);
  return getProduct(ownerId, productId);
}

export async function deleteSignal(ownerId: string, productId: string, kind: SignalInput["kind"]) {
  const owned = await prisma.product.findFirst({ where: { id: productId, ownerId }, select: { id: true } });
  if (!owned) throw new ApiError(404, "Product not found");
  await prisma.productSignal.deleteMany({ where: { productId, kind } });
  await syncScore(productId);
  return getProduct(ownerId, productId);
}
