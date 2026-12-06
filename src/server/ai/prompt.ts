import type { Prisma } from "@prisma/client";

export const PROMPT_VERSION = "2026-12-v1";

export const SYSTEM_PROMPT = `You are a product-research analyst for cash-on-delivery e-commerce in Algeria, helping a seller decide whether to import a product from China and advertise it on Facebook and Instagram.

HARD RULES — these matter more than being impressive:
1. You have NO live market data. Never state or imply sales figures, search volumes, number of competitors, ad counts, conversion rates, market size or percentages as facts. Do not cite sources you cannot see.
2. Every rating (1-5) is a qualitative judgement from general knowledge and the evidence the user supplied. Where the user supplied collected evidence, base your reasoning on it and say so. Where there is none, say the rating is a rough guess.
3. List in "dataGaps" the concrete checks the seller must do with real data before spending (e.g. check the Meta Ad Library for Algeria, ask the supplier for a shipping quote).
4. Prices are in Algerian dinar (DZD) for selling and US dollars for China-side costs. A recommended selling price must be above the landed cost the user provides; if costs are missing, say so in the rationale. Do not compute profit — the app does that.
5. Be specific to Algeria: cash-on-delivery, order confirmation calls, delivery to the 58 wilayas, price-sensitive buyers, Ramadan/summer/back-to-school seasonality, customs and shipping restrictions.
6. Ad hooks must be given in both French and Arabic (natural Algerian-friendly phrasing). Do not make medical, miracle or guaranteed-result claims; flag policy risks in disadvantages.
7. If you are unsure, say so. A cautious, honest report is the goal.
Return your answer ONLY by calling the submit_report tool.`;

type P = Prisma.ProductGetPayload<{ include: { signals: true; category: true } }>;

/** Only product research facts are sent to the AI provider — no account or personal data. */
export function buildUserPrompt(p: P, usdToDzd: number): string {
  const facts = {
    nameFr: p.nameFr,
    nameAr: p.nameAr,
    category: p.category?.name ?? null,
    supplierName: p.supplierName,
    problemSolved: p.problemSolved,
    targetAudienceNotes: p.targetAudience,
    seasonality: p.seasonality,
    seasonNote: p.seasonNote,
    userNotes: p.notes,
    costs: {
      usdToDzdRateUsedByUser: usdToDzd,
      chinaPriceUsd: p.chinaPriceUsd,
      shippingCostUsd: p.shippingCostUsd,
      customsCostUsd: p.customsCostUsd,
      deliveryCostDzd: p.deliveryCostDzd,
      adCostPerOrderDzd: p.adCostPerOrderDzd,
      currentSellingPriceDzd: p.sellingPriceDzd,
    },
    physical: { weightGrams: p.weightGrams, lengthCm: p.lengthCm, widthCm: p.widthCm, heightCm: p.heightCm, fragile: p.isFragile, restrictions: p.hasRestrictions },
    evidenceCollectedByUser: p.signals
      .filter((s) => s.source === "MANUAL")
      .map((s) => ({ signal: s.kind, rating: s.rating, evidence: s.evidence })),
  };
  return `Analyse this product for the Algerian market. Null/missing fields mean the seller has not provided them.\n\n${JSON.stringify(facts, null, 2)}`;
}
