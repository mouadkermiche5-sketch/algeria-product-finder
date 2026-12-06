export interface ProfitInputs {
  chinaPriceUsd?: number | null;
  shippingCostUsd?: number | null;
  customsCostUsd?: number | null;
  deliveryCostDzd?: number | null;
  adCostPerOrderDzd?: number | null;
  sellingPriceDzd?: number | null;
  usdToDzd: number;
}

export interface ProfitResult {
  /** China price + shipping + customs, in DZD. null when the China price or rate is missing. */
  landedCostDzd: number | null;
  /** selling price − landed cost − delivery. null when not computable. */
  grossProfitDzd: number | null;
  /** gross profit − ad cost per order. null when not computable. */
  netProfitDzd: number | null;
  /** net profit / selling price, 0..1 (can be negative). */
  netMarginPct: number | null;
  /** The highest cost-per-order you can pay for ads before losing money. */
  breakEvenAdCostDzd: number | null;
  /** selling price / gross profit: ROAS needed to break even. */
  breakEvenRoas: number | null;
  /** Cost fields that were blank and treated as 0 — profit is optimistic until they're filled. */
  assumedZero: string[];
}

const LABELS: Record<string, string> = {
  shippingCostUsd: "shipping",
  customsCostUsd: "customs",
  deliveryCostDzd: "Algerian delivery",
  adCostPerOrderDzd: "ad cost per order",
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Transparent unit economics. No hidden assumptions: blank optional costs count as 0
 * and are reported in `assumedZero` so the UI can warn that the profit is optimistic.
 */
export function computeProfit(i: ProfitInputs): ProfitResult {
  const empty: ProfitResult = {
    landedCostDzd: null,
    grossProfitDzd: null,
    netProfitDzd: null,
    netMarginPct: null,
    breakEvenAdCostDzd: null,
    breakEvenRoas: null,
    assumedZero: [],
  };
  if (!isNum(i.chinaPriceUsd) || !isNum(i.usdToDzd) || i.usdToDzd <= 0) return empty;

  const assumedZero: string[] = [];
  const pick = (k: keyof ProfitInputs) => {
    const v = i[k];
    if (isNum(v)) return v;
    assumedZero.push(LABELS[k] ?? k);
    return 0;
  };
  const shipping = pick("shippingCostUsd");
  const customs = pick("customsCostUsd");
  const landed = round2((i.chinaPriceUsd + shipping + customs) * i.usdToDzd);

  if (!isNum(i.sellingPriceDzd) || i.sellingPriceDzd <= 0) {
    return { ...empty, landedCostDzd: landed, assumedZero };
  }
  const delivery = pick("deliveryCostDzd");
  const ads = pick("adCostPerOrderDzd");
  const gross = round2(i.sellingPriceDzd - landed - delivery);
  const net = round2(gross - ads);
  return {
    landedCostDzd: landed,
    grossProfitDzd: gross,
    netProfitDzd: net,
    netMarginPct: net / i.sellingPriceDzd,
    breakEvenAdCostDzd: gross > 0 ? gross : 0,
    breakEvenRoas: gross > 0 ? round2(i.sellingPriceDzd / gross) : null,
    assumedZero,
  };
}
