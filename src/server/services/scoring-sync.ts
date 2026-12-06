import { prisma } from "../db";
import { computeProfit } from "@/lib/profit";
import { scoreProduct, type ScoreInput, type ScoreResult } from "@/lib/scoring";
import type { Prisma } from "@prisma/client";
import type { SourcedField, SourceValue } from "@/lib/constants";

type ProductWithSignals = Prisma.ProductGetPayload<{ include: { signals: true } }>;

export function buildScoreInput(p: ProductWithSignals, usdToDzd: number): ScoreInput {
  const signals: ScoreInput["signals"] = {};
  for (const s of p.signals) signals[s.kind] = { rating: s.rating, source: s.source };
  return {
    usdToDzd,
    chinaPriceUsd: p.chinaPriceUsd,
    shippingCostUsd: p.shippingCostUsd,
    customsCostUsd: p.customsCostUsd,
    deliveryCostDzd: p.deliveryCostDzd,
    adCostPerOrderDzd: p.adCostPerOrderDzd,
    sellingPriceDzd: p.sellingPriceDzd,
    fieldSources: (p.fieldSources ?? {}) as Partial<Record<SourcedField, SourceValue>>,
    weightGrams: p.weightGrams,
    lengthCm: p.lengthCm,
    widthCm: p.widthCm,
    heightCm: p.heightCm,
    isFragile: p.isFragile,
    hasRestrictions: p.hasRestrictions,
    signals,
  };
}

export function evaluate(p: ProductWithSignals, usdToDzd: number) {
  const input = buildScoreInput(p, usdToDzd);
  return { score: scoreProduct(input), profit: computeProfit(input) };
}

function cachedFields(score: ScoreResult, profit: ReturnType<typeof computeProfit>) {
  return {
    score: score.total,
    scoreCoverage: score.coverage,
    netProfitDzd: profit.netProfitDzd,
    netMarginPct: profit.netMarginPct,
  };
}

export async function syncScore(productId: string, usdToDzd?: number) {
  const p = await prisma.product.findUniqueOrThrow({ where: { id: productId }, include: { signals: true } });
  const rate = usdToDzd ?? (await prisma.setting.findUnique({ where: { userId: p.ownerId } }))?.usdToDzd ?? 135;
  const { score, profit } = evaluate(p, rate);
  await prisma.product.update({ where: { id: productId }, data: cachedFields(score, profit), select: { id: true } });
}

export async function syncAllScores(userId: string) {
  const rate = (await prisma.setting.findUnique({ where: { userId } }))?.usdToDzd ?? 135;
  const all = await prisma.product.findMany({ where: { ownerId: userId }, include: { signals: true } });
  const BATCH = 100;
  for (let i = 0; i < all.length; i += BATCH) {
    await prisma.$transaction(
      all.slice(i, i + BATCH).map((p) => {
        const { score, profit } = evaluate(p, rate);
        return prisma.product.update({ where: { id: p.id }, data: cachedFields(score, profit), select: { id: true } });
      }),
    );
  }
}
