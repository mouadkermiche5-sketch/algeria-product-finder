export const STATUSES = ["IDEA", "RESEARCHING", "AWAITING_TEST", "TESTING", "APPROVED", "REJECTED"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  IDEA: "Idea",
  RESEARCHING: "Researching",
  AWAITING_TEST: "Awaiting test",
  TESTING: "Testing",
  APPROVED: "Approved",
  REJECTED: "Rejected",
};

export const SEASONALITIES = ["UNKNOWN", "EVERGREEN", "SEASONAL"] as const;
export type SeasonalityValue = (typeof SEASONALITIES)[number];
export const SEASONALITY_LABEL: Record<SeasonalityValue, string> = {
  UNKNOWN: "Unknown",
  EVERGREEN: "Evergreen",
  SEASONAL: "Seasonal",
};

export const SOURCES = ["MANUAL", "AI_ESTIMATE"] as const;
export type SourceValue = (typeof SOURCES)[number];
export const SOURCE_LABEL: Record<SourceValue, string> = {
  MANUAL: "Collected / entered by you",
  AI_ESTIMATE: "AI estimate",
};

export const SIGNAL_KINDS = ["DEMAND", "COMPETITION", "ADVERTISING", "UNIQUENESS"] as const;
export type SignalKindValue = (typeof SIGNAL_KINDS)[number];

export const SIGNAL_META: Record<
  SignalKindValue,
  { label: string; scale: string[]; help: string; evidenceHint: string }
> = {
  DEMAND: {
    label: "Market demand",
    scale: ["Very low", "Low", "Medium", "High", "Very high"],
    help: "Is there evidence Algerians are searching for / buying this?",
    evidenceHint: "e.g. Google Trends DZ interest, number of active local listings, comments on competitor ads",
  },
  COMPETITION: {
    label: "Competition",
    scale: ["Almost none", "Low", "Moderate", "High", "Saturated"],
    help: "How many local sellers/ads already push this? (5 = saturated)",
    evidenceHint: "e.g. '14 active ads in Meta Ad Library (DZ) on 2026-11-30', Ouedkniss/Jumia listing count",
  },
  ADVERTISING: {
    label: "Advertising potential",
    scale: ["Very poor", "Poor", "OK", "Good", "Excellent"],
    help: "Visual wow-factor, clear problem/solution, impulse price — will it work as a Facebook/Instagram video ad?",
    evidenceHint: "e.g. similar product videos with strong engagement, demonstrable in 15 seconds",
  },
  UNIQUENESS: {
    label: "Uniqueness",
    scale: ["Commodity", "Common", "Some edge", "Distinct", "Unique"],
    help: "Is it hard to find locally / differentiated from what's on the market?",
    evidenceHint: "e.g. not found on Jumia/Ouedkniss, novel mechanism",
  },
};

/** Numeric product fields that can carry a provenance tag. */
export const SOURCED_FIELDS = [
  "chinaPriceUsd",
  "shippingCostUsd",
  "customsCostUsd",
  "deliveryCostDzd",
  "adCostPerOrderDzd",
  "sellingPriceDzd",
] as const;
export type SourcedField = (typeof SOURCED_FIELDS)[number];

export const DEFAULT_CATEGORIES: { name: string; nameAr: string }[] = [
  { name: "Home & Kitchen", nameAr: "المنزل والمطبخ" },
  { name: "Beauty & Personal Care", nameAr: "الجمال والعناية الشخصية" },
  { name: "Gadgets & Electronics", nameAr: "الأجهزة والإلكترونيات" },
  { name: "Car Accessories", nameAr: "إكسسوارات السيارات" },
  { name: "Baby & Kids", nameAr: "الأطفال والرضع" },
  { name: "Pets", nameAr: "الحيوانات الأليفة" },
  { name: "Fitness & Sports", nameAr: "اللياقة والرياضة" },
  { name: "Health & Wellness", nameAr: "الصحة والعافية" },
  { name: "Tools & DIY", nameAr: "الأدوات والصيانة" },
  { name: "Fashion Accessories", nameAr: "إكسسوارات الموضة" },
];
