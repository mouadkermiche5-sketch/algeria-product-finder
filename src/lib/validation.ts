import { z } from "zod";
import { SEASONALITIES, SIGNAL_KINDS, SOURCED_FIELDS, SOURCES, STATUSES } from "./constants";

/** Blank strings become null so forms can clear a field. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : v === undefined ? undefined : null));

/** Only http(s) URLs — prevents `javascript:` links being rendered as hrefs. */
const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .nullish()
  .transform((v) => (v ? v : v === undefined ? undefined : null))
  .refine(
    (v) => {
      if (!v) return true;
      try {
        const u = new URL(v);
        return u.protocol === "http:" || u.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Must be a valid http(s) URL" },
  );

/** Image may also be a locally uploaded file served by this app. */
const imageUrl = z
  .string()
  .trim()
  .max(2000)
  .nullish()
  .transform((v) => (v ? v : v === undefined ? undefined : null))
  .refine(
    (v) => {
      if (!v) return true;
      if (/^\/api\/uploads\/[a-f0-9-]+\.(jpg|png|webp)$/.test(v)) return true;
      try {
        const u = new URL(v);
        return u.protocol === "http:" || u.protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "Must be an http(s) URL or an uploaded image" },
  );

const num = (max: number) => z.number().finite().min(0).max(max).nullish();

export const fieldSourcesSchema = z.partialRecord(z.enum(SOURCED_FIELDS), z.enum(SOURCES));

const productBase = {
  nameFr: z.string().trim().min(1, "French name is required").max(200),
  nameAr: text(200),
  categoryId: z.string().trim().min(1).max(60).nullish(),
  imageUrl,
  supplierName: text(200),
  supplierUrl: httpUrl,
  chinaPriceUsd: num(1_000_000),
  shippingCostUsd: num(1_000_000),
  customsCostUsd: num(1_000_000),
  deliveryCostDzd: num(100_000_000),
  adCostPerOrderDzd: num(100_000_000),
  sellingPriceDzd: num(100_000_000),
  fieldSources: fieldSourcesSchema.optional(),
  weightGrams: z.number().int().min(1).max(1_000_000).nullish(),
  lengthCm: num(10_000),
  widthCm: num(10_000),
  heightCm: num(10_000),
  isFragile: z.boolean().optional(),
  hasRestrictions: z.boolean().optional(),
  targetAudience: text(2000),
  problemSolved: text(2000),
  solvesProblem: z.boolean().nullish(),
  seasonality: z.enum(SEASONALITIES).optional(),
  seasonNote: text(300),
  notes: text(10_000),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  status: z.enum(STATUSES).optional(),
  rejectionReason: text(1000),
};

export const productCreateSchema = z.object(productBase).strict();
export const productUpdateSchema = z.object(productBase).partial().strict();
export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;

export const signalSchema = z.object({
  kind: z.enum(SIGNAL_KINDS),
  rating: z.number().int().min(1).max(5),
  source: z.enum(SOURCES),
  evidence: text(1000),
  evidenceUrl: httpUrl,
});
export const signalsPutSchema = z.object({ signals: z.array(signalSchema).max(SIGNAL_KINDS.length) });
export type SignalInput = z.infer<typeof signalSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(8, "At least 8 characters").max(200),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

export const settingsSchema = z
  .object({
    usdToDzd: z.number().finite().gt(0).max(100_000),
    defaultDeliveryDzd: num(100_000_000),
    defaultAdCostDzd: num(100_000_000),
  })
  .strict();

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(80),
  nameAr: text(80),
});

export const listQuerySchema = z.object({
  q: z.string().trim().max(200).optional(),
  categoryId: z.string().trim().max(60).optional(),
  status: z.enum(STATUSES).optional(),
  seasonality: z.enum(SEASONALITIES).optional(),
  solvesProblem: z.enum(["true", "false"]).optional(),
  minScore: z.coerce.number().int().min(0).max(100).optional(),
  maxScore: z.coerce.number().int().min(0).max(100).optional(),
  sort: z.enum(["updated", "created", "score", "name", "margin", "profit"]).default("updated"),
  dir: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListQuery = z.infer<typeof listQuerySchema>;
