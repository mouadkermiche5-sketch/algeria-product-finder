import type { getProduct, listProducts } from "@/server/services/products";
import type { getDashboard } from "@/server/services/dashboard";

export type Jsonify<T> = T extends Date ? string : T extends (infer U)[] ? Jsonify<U>[] : T extends object ? { [K in keyof T]: Jsonify<T[K]> } : T;

export type ProductDTO = Jsonify<Awaited<ReturnType<typeof getProduct>>>;
export type ProductListItem = Jsonify<Awaited<ReturnType<typeof listProducts>>["items"][number]>;
export type ProductListResult = Jsonify<Awaited<ReturnType<typeof listProducts>>>;
export type DashboardDTO = Jsonify<Awaited<ReturnType<typeof getDashboard>>>;
export interface CategoryDTO { id: string; name: string; nameAr: string | null; productCount?: number }
export interface SettingsDTO { usdToDzd: number; rateConfirmed: boolean; defaultDeliveryDzd: number | null; defaultAdCostDzd: number | null }
