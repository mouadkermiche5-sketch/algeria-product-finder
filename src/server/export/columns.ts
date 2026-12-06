import type { Cell } from "@/lib/csv";
import { SEASONALITY_LABEL, STATUS_LABEL, type SignalKindValue, type SourcedField } from "@/lib/constants";
import type { ExportProduct } from "./data";

export interface Column {
  header: string;
  width: number;
  fmt?: string;
  get: (p: ExportProduct) => Cell;
  /** When this returns true the cell holds an AI estimate (highlighted in Excel). */
  ai?: (p: ExportProduct) => boolean;
}

const src = (p: ExportProduct) => (p.fieldSources ?? {}) as Partial<Record<SourcedField, string>>;
const aiField = (f: SourcedField) => (p: ExportProduct) => src(p)[f] === "AI_ESTIMATE" && (p as unknown as Record<string, unknown>)[f] != null;
const sig = (p: ExportProduct, k: SignalKindValue) => p.signals.find((s) => s.kind === k);
const sourceLabel = (s?: string) => (s === "AI_ESTIMATE" ? "AI estimate" : s === "MANUAL" ? "Collected/entered" : "");
const yn = (v: boolean | null) => (v === null ? "" : v ? "Yes" : "No");
const round = (n: number | null | undefined, d = 2) => (n == null ? null : Math.round(n * 10 ** d) / 10 ** d);

export const columns: Column[] = [
  { header: "Name (FR)", width: 30, get: (p) => p.nameFr },
  { header: "Name (AR)", width: 26, get: (p) => p.nameAr },
  { header: "Category", width: 22, get: (p) => p.category?.name },
  { header: "Status", width: 14, get: (p) => STATUS_LABEL[p.status] },
  { header: "Score (0-100)", width: 12, get: (p) => p.evaluation.score.total },
  { header: "Data coverage %", width: 14, get: (p) => p.evaluation.score.coverage },
  { header: "% of score from AI estimates", width: 16, get: (p) => p.evaluation.score.aiShare },
  { header: "Supplier", width: 20, get: (p) => p.supplierName },
  { header: "Supplier link", width: 30, get: (p) => p.supplierUrl },
  { header: "Image URL", width: 24, get: (p) => p.imageUrl },
  { header: "China price (USD)", width: 14, fmt: "#,##0.00", get: (p) => p.chinaPriceUsd, ai: aiField("chinaPriceUsd") },
  { header: "Shipping (USD/unit)", width: 14, fmt: "#,##0.00", get: (p) => p.shippingCostUsd, ai: aiField("shippingCostUsd") },
  { header: "Customs (USD/unit)", width: 14, fmt: "#,##0.00", get: (p) => p.customsCostUsd, ai: aiField("customsCostUsd") },
  { header: "Landed cost (DZD)", width: 14, fmt: "#,##0", get: (p) => round(p.evaluation.profit.landedCostDzd, 0) },
  { header: "Delivery in Algeria (DZD)", width: 16, fmt: "#,##0", get: (p) => p.deliveryCostDzd, ai: aiField("deliveryCostDzd") },
  { header: "Ad cost / order (DZD)", width: 14, fmt: "#,##0", get: (p) => p.adCostPerOrderDzd, ai: aiField("adCostPerOrderDzd") },
  { header: "Selling price (DZD)", width: 14, fmt: "#,##0", get: (p) => p.sellingPriceDzd, ai: aiField("sellingPriceDzd") },
  { header: "Net profit / order (DZD)", width: 16, fmt: "#,##0", get: (p) => round(p.evaluation.profit.netProfitDzd, 0) },
  { header: "Net margin", width: 11, fmt: "0.0%", get: (p) => round(p.evaluation.profit.netMarginPct, 4) },
  { header: "Weight (g)", width: 10, get: (p) => p.weightGrams },
  { header: "Length (cm)", width: 10, get: (p) => p.lengthCm },
  { header: "Width (cm)", width: 10, get: (p) => p.widthCm },
  { header: "Height (cm)", width: 10, get: (p) => p.heightCm },
  { header: "Fragile", width: 8, get: (p) => yn(p.isFragile) },
  { header: "Shipping restrictions", width: 12, get: (p) => yn(p.hasRestrictions) },
  { header: "Target audience", width: 30, get: (p) => p.targetAudience },
  { header: "Problem solved", width: 30, get: (p) => p.problemSolved },
  { header: "Solves a real problem", width: 12, get: (p) => yn(p.solvesProblem) },
  { header: "Seasonality", width: 12, get: (p) => SEASONALITY_LABEL[p.seasonality] },
  { header: "Season note", width: 18, get: (p) => p.seasonNote },
  ...(["DEMAND", "COMPETITION", "ADVERTISING", "UNIQUENESS"] as const).flatMap<Column>((k) => {
    const name = k[0] + k.slice(1).toLowerCase();
    return [
      { header: `${name} (1-5)`, width: 11, get: (p) => sig(p, k)?.rating, ai: (p) => sig(p, k)?.source === "AI_ESTIMATE" },
      { header: `${name} source`, width: 16, get: (p) => sourceLabel(sig(p, k)?.source) },
      { header: `${name} evidence`, width: 34, get: (p) => sig(p, k)?.evidence },
    ];
  }),
  { header: "Tags", width: 20, get: (p) => p.tags.join(", ") },
  { header: "Notes", width: 36, get: (p) => p.notes },
  { header: "Rejection reason", width: 24, get: (p) => p.rejectionReason },
  { header: "Created", width: 18, get: (p) => p.createdAt },
  { header: "Updated", width: 18, get: (p) => p.updatedAt },
];
