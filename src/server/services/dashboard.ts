import { prisma } from "../db";
import { STATUSES } from "@/lib/constants";

export async function getDashboard(ownerId: string) {
  const [byStatus, byCategory, top, awaiting, buckets, lowCoverage, categories, recent] = await Promise.all([
    prisma.product.groupBy({ by: ["status"], where: { ownerId }, _count: { _all: true } }),
    prisma.product.groupBy({ by: ["categoryId"], where: { ownerId }, _count: { _all: true } }),
    prisma.product.findMany({
      where: { ownerId, status: { notIn: ["REJECTED", "APPROVED"] }, score: { not: null } },
      orderBy: [{ score: "desc" }, { updatedAt: "desc" }],
      take: 5,
      select: { id: true, nameFr: true, nameAr: true, imageUrl: true, score: true, scoreCoverage: true, netMarginPct: true, status: true },
    }),
    prisma.product.findMany({
      where: { ownerId, status: "AWAITING_TEST" },
      orderBy: [{ score: { sort: "desc", nulls: "last" } }],
      take: 5,
      select: { id: true, nameFr: true, nameAr: true, imageUrl: true, score: true, scoreCoverage: true, status: true },
    }),
    prisma.$queryRaw<{ bucket: string; n: bigint }[]>`
      SELECT CASE WHEN score IS NULL THEN 'none' WHEN score < 40 THEN 'weak' WHEN score < 60 THEN 'marginal' WHEN score < 75 THEN 'promising' ELSE 'strong' END AS bucket,
             COUNT(*)::bigint AS n
      FROM "Product" WHERE "ownerId" = ${ownerId} GROUP BY 1`,
    prisma.product.count({ where: { ownerId, OR: [{ scoreCoverage: null }, { scoreCoverage: { lt: 60 } }] } }),
    prisma.category.findMany({ where: { ownerId }, select: { id: true, name: true } }),
    prisma.product.findMany({ where: { ownerId }, orderBy: { updatedAt: "desc" }, take: 5, select: { id: true, nameFr: true, status: true, updatedAt: true } }),
  ]);

  const status = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<(typeof STATUSES)[number], number>;
  for (const r of byStatus) status[r.status] = r._count._all;
  const total = Object.values(status).reduce((a, b) => a + b, 0);
  const catName = new Map(categories.map((c) => [c.id, c.name]));

  return {
    total,
    status,
    awaitingTesting: status.AWAITING_TEST,
    approved: status.APPROVED,
    rejected: status.REJECTED,
    bestOpportunities: top,
    awaitingTestingList: awaiting,
    categories: byCategory
      .map((c) => ({ id: c.categoryId, name: c.categoryId ? (catName.get(c.categoryId) ?? "Unknown") : "Uncategorised", count: c._count._all }))
      .sort((a, b) => b.count - a.count),
    scoreBuckets: Object.fromEntries(buckets.map((b) => [b.bucket, Number(b.n)])) as Record<string, number>,
    needsMoreData: lowCoverage,
    recent,
  };
}
