import { computeProfit, type ProfitInputs } from "./profit";
import type { SignalKindValue, SourceValue, SourcedField } from "./constants";

export type ComponentKey = "demand" | "margin" | "competition" | "advertising" | "shipping" | "uniqueness";

export interface ScoreComponent {
  key: ComponentKey;
  label: string;
  max: number;
  /** null = no data yet. Counted as 0 in the total, and reduces `coverage`. */
  points: number | null;
  source: SourceValue | "COMPUTED" | null;
  detail: string;
}

export type Verdict = "STRONG" | "PROMISING" | "MARGINAL" | "WEAK" | "INCOMPLETE";

export interface ScoreResult {
  /** 0..100. Missing components count as 0 (conservative). */
  total: number;
  /** % of the 100 points that rest on actual data (0..100). */
  coverage: number;
  /** % of the *known* points that rest on AI estimates rather than your own data (0..100). */
  aiShare: number;
  verdict: Verdict;
  components: ScoreComponent[];
}

export interface ScoreInput extends ProfitInputs {
  signals: Partial<Record<SignalKindValue, { rating: number; source: SourceValue }>>;
  fieldSources?: Partial<Record<SourcedField, SourceValue>>;
  weightGrams?: number | null;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  isFragile?: boolean;
  hasRestrictions?: boolean;
}

export const WEIGHTS = { demand: 25, margin: 25, competition: 15, advertising: 15, shipping: 10, uniqueness: 10 } as const;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const r1 = (n: number) => Math.round(n * 10) / 10;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Margin curve: 0 points at ≤10% net margin, full points at ≥45%. */
export const MARGIN_FLOOR = 0.1;
export const MARGIN_CEIL = 0.45;

/** Volumetric divisor used by most air couriers (cm³ per kg). */
export const VOLUMETRIC_DIVISOR = 5000;

export function chargeableWeightKg(i: Pick<ScoreInput, "weightGrams" | "lengthCm" | "widthCm" | "heightCm">) {
  if (!isNum(i.weightGrams) || i.weightGrams <= 0) return null;
  const actual = i.weightGrams / 1000;
  const hasDims = isNum(i.lengthCm) && isNum(i.widthCm) && isNum(i.heightCm);
  const volumetric = hasDims ? (i.lengthCm! * i.widthCm! * i.heightCm!) / VOLUMETRIC_DIVISOR : null;
  return { actual, volumetric, chargeable: Math.max(actual, volumetric ?? 0) };
}

function shippingTier(kg: number): number {
  if (kg <= 0.3) return 1;
  if (kg <= 0.5) return 0.85;
  if (kg <= 1) return 0.7;
  if (kg <= 2) return 0.45;
  if (kg <= 5) return 0.2;
  return 0;
}

function ratingComponent(
  key: ComponentKey,
  label: string,
  max: number,
  sig: { rating: number; source: SourceValue } | undefined,
  invert: boolean,
): ScoreComponent {
  if (!sig) return { key, label, max, points: null, source: null, detail: "No rating yet — add evidence or request an AI estimate." };
  const frac = invert ? (5 - sig.rating) / 4 : (sig.rating - 1) / 4;
  return {
    key,
    label,
    max,
    points: r1(max * clamp01(frac)),
    source: sig.source,
    detail: `Rated ${sig.rating}/5${invert ? " (5 = most competition)" : ""}.`,
  };
}

export function scoreProduct(i: ScoreInput): ScoreResult {
  const w = WEIGHTS;
  const components: ScoreComponent[] = [];

  components.push(ratingComponent("demand", "Market demand", w.demand, i.signals.DEMAND, false));

  // Margin (computed from entered costs)
  const profit = computeProfit(i);
  if (profit.netMarginPct === null) {
    components.push({ key: "margin", label: "Profit margin", max: w.margin, points: null, source: null, detail: "Needs China price and Algerian selling price." });
  } else {
    const usedFields: SourcedField[] = ["chinaPriceUsd", "shippingCostUsd", "customsCostUsd", "deliveryCostDzd", "adCostPerOrderDzd", "sellingPriceDzd"];
    const anyAi = usedFields.some((f) => isNum((i as unknown as Record<string, unknown>)[f]) && i.fieldSources?.[f] === "AI_ESTIMATE");
    const m = profit.netMarginPct;
    const frac = clamp01((m - MARGIN_FLOOR) / (MARGIN_CEIL - MARGIN_FLOOR));
    const missing = profit.assumedZero.length ? ` Blank costs treated as 0: ${profit.assumedZero.join(", ")}.` : "";
    components.push({
      key: "margin",
      label: "Profit margin",
      max: w.margin,
      points: r1(w.margin * frac),
      source: anyAi ? "AI_ESTIMATE" : "MANUAL",
      detail: `Net margin ${(m * 100).toFixed(1)}% (0 pts at ≤${MARGIN_FLOOR * 100}%, full at ≥${MARGIN_CEIL * 100}%).${missing}`,
    });
  }

  components.push(ratingComponent("competition", "Competition", w.competition, i.signals.COMPETITION, true));
  components.push(ratingComponent("advertising", "Advertising potential", w.advertising, i.signals.ADVERTISING, false));

  // Shipping suitability (computed from entered specs)
  const wt = chargeableWeightKg(i);
  if (!wt) {
    components.push({ key: "shipping", label: "Shipping suitability", max: w.shipping, points: null, source: null, detail: "Needs product weight (dimensions improve accuracy)." });
  } else {
    let frac = shippingTier(wt.chargeable);
    const notes = [`Chargeable weight ${wt.chargeable.toFixed(2)} kg${wt.volumetric === null ? " (no dimensions: volumetric weight unknown)" : ""}.`];
    if (i.isFragile) { frac -= 0.2; notes.push("Fragile −2."); }
    if (i.hasRestrictions) { frac -= 0.3; notes.push("Shipping/customs restrictions −3."); }
    components.push({ key: "shipping", label: "Shipping suitability", max: w.shipping, points: r1(w.shipping * clamp01(frac)), source: "COMPUTED", detail: notes.join(" ") });
  }

  components.push(ratingComponent("uniqueness", "Uniqueness", w.uniqueness, i.signals.UNIQUENESS, false));

  let total = 0, known = 0, ai = 0;
  for (const c of components) {
    if (c.points === null) continue;
    total += c.points;
    known += c.max;
    if (c.source === "AI_ESTIMATE") ai += c.max;
  }
  const coverage = Math.round(known);
  const aiShare = known === 0 ? 0 : Math.round((ai / known) * 100);
  const t = Math.round(total);

  let verdict: Verdict;
  if (coverage < 60) verdict = "INCOMPLETE";
  else if (t >= 75) verdict = "STRONG";
  else if (t >= 60) verdict = "PROMISING";
  else if (t >= 40) verdict = "MARGINAL";
  else verdict = "WEAK";

  return { total: t, coverage, aiShare, verdict, components };
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  STRONG: "Strong candidate",
  PROMISING: "Promising",
  MARGINAL: "Marginal",
  WEAK: "Weak",
  INCOMPLETE: "Not enough data",
};
