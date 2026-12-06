import { describe, expect, it } from "vitest";
import { computeProfit } from "../src/lib/profit";
import { scoreProduct, WEIGHTS, chargeableWeightKg } from "../src/lib/scoring";
import { toCsv, escapeCsv } from "../src/lib/csv";
import { productCreateSchema, productUpdateSchema, signalSchema } from "../src/lib/validation";
import { researchLinks } from "../src/lib/research-links";

const base = { usdToDzd: 100 };

describe("computeProfit", () => {
  it("computes landed cost, profit, margin and break-even", () => {
    const p = computeProfit({ ...base, chinaPriceUsd: 4, shippingCostUsd: 1, customsCostUsd: 0.5, deliveryCostDzd: 400, adCostPerOrderDzd: 600, sellingPriceDzd: 2500 });
    expect(p.landedCostDzd).toBe(550);
    expect(p.grossProfitDzd).toBe(1550);
    expect(p.netProfitDzd).toBe(950);
    expect(p.netMarginPct).toBeCloseTo(0.38, 5);
    expect(p.breakEvenAdCostDzd).toBe(1550);
    expect(p.breakEvenRoas).toBeCloseTo(1.61, 2);
    expect(p.assumedZero).toEqual([]);
  });
  it("reports blank costs as assumed zero instead of hiding them", () => {
    const p = computeProfit({ ...base, chinaPriceUsd: 4, sellingPriceDzd: 2000 });
    expect(p.assumedZero).toEqual(["shipping", "customs", "Algerian delivery", "ad cost per order"]);
    expect(p.netProfitDzd).toBe(1600);
  });
  it("returns nulls without a China price or rate", () => {
    expect(computeProfit({ ...base, sellingPriceDzd: 2000 }).netProfitDzd).toBeNull();
    expect(computeProfit({ usdToDzd: 0, chinaPriceUsd: 3, sellingPriceDzd: 2000 }).netProfitDzd).toBeNull();
  });
  it("handles negative profit without a break-even ROAS", () => {
    const p = computeProfit({ ...base, chinaPriceUsd: 20, sellingPriceDzd: 1000 });
    expect(p.netProfitDzd).toBe(-1000);
    expect(p.breakEvenAdCostDzd).toBe(0);
    expect(p.breakEvenRoas).toBeNull();
  });
});

const full = {
  ...base,
  chinaPriceUsd: 4, shippingCostUsd: 1, customsCostUsd: 0.5, deliveryCostDzd: 400, adCostPerOrderDzd: 600, sellingPriceDzd: 2500,
  weightGrams: 200, lengthCm: 10, widthCm: 10, heightCm: 5,
  signals: {
    DEMAND: { rating: 5, source: "MANUAL" as const },
    COMPETITION: { rating: 1, source: "MANUAL" as const },
    ADVERTISING: { rating: 5, source: "MANUAL" as const },
    UNIQUENESS: { rating: 5, source: "MANUAL" as const },
  },
};

describe("scoreProduct", () => {
  it("weights sum to 100", () => {
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it("gives a near-perfect product close to 100 with full coverage", () => {
    const s = scoreProduct(full);
    // margin 38% => (0.38-0.10)/0.35 = 0.8 => 20 pts; everything else maxed
    expect(s.total).toBe(95);
    expect(s.coverage).toBe(100);
    expect(s.aiShare).toBe(0);
    expect(s.verdict).toBe("STRONG");
  });
  it("counts missing data as 0 and lowers coverage — never invents points", () => {
    const s = scoreProduct({ ...base, signals: {} });
    expect(s.total).toBe(0);
    expect(s.coverage).toBe(0);
    expect(s.verdict).toBe("INCOMPLETE");
    expect(s.components.every((c) => c.points === null)).toBe(true);
  });
  it("inverts competition (5 = saturated scores 0)", () => {
    const s = scoreProduct({ ...base, signals: { COMPETITION: { rating: 5, source: "MANUAL" } } });
    expect(s.components.find((c) => c.key === "competition")!.points).toBe(0);
    const s2 = scoreProduct({ ...base, signals: { COMPETITION: { rating: 1, source: "MANUAL" } } });
    expect(s2.components.find((c) => c.key === "competition")!.points).toBe(15);
  });
  it("tracks the share of the score that rests on AI estimates", () => {
    const s = scoreProduct({ ...full, signals: { ...full.signals, DEMAND: { rating: 5, source: "AI_ESTIMATE" } } });
    expect(s.aiShare).toBe(25);
  });
  it("marks margin as AI-sourced when a used price field is an AI estimate", () => {
    const s = scoreProduct({ ...full, fieldSources: { sellingPriceDzd: "AI_ESTIMATE" } });
    expect(s.components.find((c) => c.key === "margin")!.source).toBe("AI_ESTIMATE");
    expect(s.aiShare).toBe(25);
  });
  it("margin curve: 0 at <=10%, full at >=45%", () => {
    const m = (price: number) => scoreProduct({ ...base, chinaPriceUsd: 10, sellingPriceDzd: price, signals: {} }).components.find((c) => c.key === "margin")!.points;
    expect(m(1100)).toBe(0); // 0 profit
    expect(m(1000)).toBe(0); // negative
    expect(m(2000)).toBe(25); // 50% margin
  });
  it("penalises heavy, bulky, fragile and restricted items", () => {
    const sh = (o: object) => scoreProduct({ ...base, signals: {}, ...o }).components.find((c) => c.key === "shipping")!.points;
    expect(sh({ weightGrams: 200 })).toBe(10);
    expect(sh({ weightGrams: 200, isFragile: true })).toBe(8);
    expect(sh({ weightGrams: 200, isFragile: true, hasRestrictions: true })).toBe(5);
    expect(sh({ weightGrams: 6000 })).toBe(0);
    // light but bulky: volumetric 50*40*30/5000 = 12kg
    expect(sh({ weightGrams: 300, lengthCm: 50, widthCm: 40, heightCm: 30 })).toBe(0);
    expect(sh({})).toBeNull();
  });
  it("computes chargeable weight as max(actual, volumetric)", () => {
    expect(chargeableWeightKg({ weightGrams: 300, lengthCm: 50, widthCm: 40, heightCm: 30 })!.chargeable).toBe(12);
  });
});

describe("csv", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(escapeCsv('a,"b"\nc')).toBe('"a,""b""\nc"');
  });
  it("neutralises formula injection in text but not in negative numbers", () => {
    expect(escapeCsv("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`);
    expect(escapeCsv("+1")).toBe("'+1");
    expect(escapeCsv(-5)).toBe("-5");
  });
  it("starts with a BOM and keeps Arabic intact", () => {
    const out = toCsv(["a"], [["مرحبا"]]);
    expect(out.startsWith("﻿")).toBe(true);
    expect(out).toContain("مرحبا");
  });
});

describe("validation", () => {
  it("requires a French name", () => {
    expect(productCreateSchema.safeParse({}).success).toBe(false);
    expect(productCreateSchema.safeParse({ nameFr: "  " }).success).toBe(false);
  });
  it("rejects javascript: URLs", () => {
    expect(productCreateSchema.safeParse({ nameFr: "x", supplierUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(productCreateSchema.safeParse({ nameFr: "x", supplierUrl: "https://a.com/p" }).success).toBe(true);
    expect(productCreateSchema.safeParse({ nameFr: "x", imageUrl: "data:text/html,x" }).success).toBe(false);
  });
  it("turns blank strings into null on update, keeps undefined untouched", () => {
    const r = productUpdateSchema.parse({ nameAr: "  " });
    expect(r.nameAr).toBeNull();
    expect("supplierUrl" in productUpdateSchema.parse({})).toBe(false);
  });
  it("rejects negative prices and unknown keys", () => {
    expect(productCreateSchema.safeParse({ nameFr: "x", chinaPriceUsd: -1 }).success).toBe(false);
    expect(productCreateSchema.safeParse({ nameFr: "x", ownerId: "evil" }).success).toBe(false);
  });
  it("validates signal ratings 1..5", () => {
    expect(signalSchema.safeParse({ kind: "DEMAND", rating: 6, source: "MANUAL" }).success).toBe(false);
    expect(signalSchema.safeParse({ kind: "DEMAND", rating: 3, source: "MANUAL" }).success).toBe(true);
  });
});

describe("research links", () => {
  it("encodes the search term", () => {
    const l = researchLinks("mini projecteur & co");
    expect(l.length).toBeGreaterThan(3);
    expect(l[0].url).toContain("country=DZ");
    expect(l[0].url).toContain("mini%20projecteur%20%26%20co");
    expect(researchLinks("  ")).toEqual([]);
  });
});
