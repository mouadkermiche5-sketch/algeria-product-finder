import { prisma } from "../db";
import { ApiError } from "../http";
import { generateReport } from "../ai/client";
import { buildUserPrompt, PROMPT_VERSION } from "../ai/prompt";
import { aiReportSchema, type AiReportContent } from "../ai/schema";
import { getSettings } from "./settings";
import { syncScore } from "./scoring-sync";
import { getProduct } from "./products";
import { SIGNAL_KINDS } from "@/lib/constants";

export async function createAiReport(ownerId: string, productId: string) {
  const product = await prisma.product.findFirst({ where: { id: productId, ownerId }, include: { signals: true, category: true } });
  if (!product) throw new ApiError(404, "Product not found");
  const settings = await getSettings(ownerId);
  const { content, model } = await generateReport(buildUserPrompt(product, settings.usdToDzd));
  return prisma.aiReport.create({ data: { productId, model: `${model} · prompt ${PROMPT_VERSION}`, content } });
}

export async function listAiReports(ownerId: string, productId: string) {
  const owned = await prisma.product.findFirst({ where: { id: productId, ownerId }, select: { id: true } });
  if (!owned) throw new ApiError(404, "Product not found");
  return prisma.aiReport.findMany({ where: { productId }, orderBy: { createdAt: "desc" }, take: 20 });
}

export async function deleteAiReport(ownerId: string, productId: string, reportId: string) {
  const r = await prisma.aiReport.deleteMany({ where: { id: reportId, productId, product: { ownerId } } });
  if (r.count === 0) throw new ApiError(404, "Report not found");
}

export interface ApplyOptions {
  signals: boolean;
  price: boolean;
  costs: boolean;
  /** Replace values you entered yourself. Default false: the AI only fills gaps. */
  overwriteManual: boolean;
}

/**
 * Copies AI estimates onto the product, tagged AI_ESTIMATE. By default never touches anything
 * the user entered themselves.
 */
export async function applyAiReport(ownerId: string, productId: string, reportId: string, opts: ApplyOptions) {
  const product = await prisma.product.findFirst({ where: { id: productId, ownerId }, include: { signals: true } });
  if (!product) throw new ApiError(404, "Product not found");
  const report = await prisma.aiReport.findFirst({ where: { id: reportId, productId } });
  if (!report) throw new ApiError(404, "Report not found");
  const parsed = aiReportSchema.safeParse(report.content);
  if (!parsed.success) throw new ApiError(422, "This stored report is no longer readable.");
  const c: AiReportContent = parsed.data;

  const applied: string[] = [];
  const skipped: string[] = [];
  const sources = { ...((product.fieldSources ?? {}) as Record<string, string>) };
  const update: Record<string, number> = {};

  const setField = (field: string, value: number | null | undefined) => {
    if (value === null || value === undefined) return;
    const current = (product as unknown as Record<string, unknown>)[field];
    const hasManual = current !== null && current !== undefined && sources[field] !== "AI_ESTIMATE";
    if (hasManual && !opts.overwriteManual) return void skipped.push(field);
    update[field] = value;
    sources[field] = "AI_ESTIMATE";
    applied.push(field);
  };

  if (opts.price) setField("sellingPriceDzd", c.pricing.recommendedDzd);
  if (opts.costs && c.costEstimates) {
    setField("shippingCostUsd", c.costEstimates.shippingCostUsd);
    setField("customsCostUsd", c.costEstimates.customsCostUsd);
    setField("deliveryCostDzd", c.costEstimates.deliveryCostDzd);
    setField("adCostPerOrderDzd", c.costEstimates.adCostPerOrderDzd);
  }
  if (Object.keys(update).length) {
    await prisma.product.update({ where: { id: productId }, data: { ...update, fieldSources: sources }, select: { id: true } });
  }

  if (opts.signals) {
    for (const kind of SIGNAL_KINDS) {
      const est = c.signalEstimates[kind.toLowerCase() as keyof AiReportContent["signalEstimates"]];
      const existing = product.signals.find((s) => s.kind === kind);
      if (existing?.source === "MANUAL" && !opts.overwriteManual) {
        skipped.push(`signal:${kind}`);
        continue;
      }
      await prisma.productSignal.upsert({
        where: { productId_kind: { productId, kind } },
        update: { rating: est.rating, source: "AI_ESTIMATE", evidence: `AI estimate (no live data): ${est.reasoning}`, evidenceUrl: null },
        create: { productId, kind, rating: est.rating, source: "AI_ESTIMATE", evidence: `AI estimate (no live data): ${est.reasoning}`, evidenceUrl: null },
      });
      applied.push(`signal:${kind}`);
    }
  }

  await syncScore(productId);
  return { applied, skipped, product: await getProduct(ownerId, productId) };
}
