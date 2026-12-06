import { z } from "zod";

const rating = z.number().int().min(1).max(5);
const strs = (min: number, max: number) => z.array(z.string().min(1).max(500)).min(min).max(max);

/**
 * Everything in this object is an AI ESTIMATE based on general knowledge — the model has
 * no live market data. The app labels it as such everywhere it is displayed or exported.
 */
export const aiReportSchema = z.object({
  summary: z.string().min(1).max(1200),
  advantages: strs(2, 8),
  disadvantages: strs(2, 8),
  targetAudience: z.object({
    summary: z.string().min(1).max(800),
    segments: strs(1, 6),
  }),
  objections: z
    .array(z.object({ objection: z.string().min(1).max(300), response: z.string().min(1).max(500) }))
    .min(2)
    .max(8),
  pricing: z.object({
    minDzd: z.number().min(0),
    recommendedDzd: z.number().min(0),
    maxDzd: z.number().min(0),
    rationale: z.string().min(1).max(800),
  }),
  costEstimates: z
    .object({
      shippingCostUsd: z.number().min(0).nullable(),
      customsCostUsd: z.number().min(0).nullable(),
      deliveryCostDzd: z.number().min(0).nullable(),
      adCostPerOrderDzd: z.number().min(0).nullable(),
      rationale: z.string().min(1).max(800),
    })
    .nullable(),
  marketing: z.object({
    angles: strs(2, 6),
    hooks: z.array(z.object({ fr: z.string().min(1).max(200), ar: z.string().min(1).max(200) })).min(2).max(6),
    creativeIdeas: strs(2, 6),
    offerIdeas: strs(1, 5),
    placements: strs(1, 5),
  }),
  testing: z.object({
    suggestedBudgetDzd: z.number().min(0),
    durationDays: z.number().int().min(1).max(60),
    creativesToTest: z.number().int().min(1).max(20),
    successCriteria: strs(1, 6),
    stopCriteria: strs(1, 6),
    notes: z.string().max(800),
  }),
  signalEstimates: z.object({
    demand: z.object({ rating, reasoning: z.string().min(1).max(500) }),
    competition: z.object({ rating, reasoning: z.string().min(1).max(500) }),
    advertising: z.object({ rating, reasoning: z.string().min(1).max(500) }),
    uniqueness: z.object({ rating, reasoning: z.string().min(1).max(500) }),
  }),
  /** What the user must verify with real data before spending money. */
  dataGaps: strs(1, 8),
});

export type AiReportContent = z.infer<typeof aiReportSchema>;
