import { notFound } from "next/navigation";
import { requirePageUser } from "@/server/auth";
import { ApiError } from "@/server/http";
import { getProduct } from "@/server/services/products";
import { aiConfig, aiConfigured } from "@/server/ai/client";
import { ProductDetail } from "@/components/product-detail";
import type { ProductDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser();
  const p = await getProduct(user.id, id).catch(() => null);
  return { title: p?.nameFr ?? "Product" };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser();
  const product = await getProduct(user.id, id).catch((e) => { if (e instanceof ApiError && e.status === 404) notFound(); throw e; });
  return <ProductDetail initial={JSON.parse(JSON.stringify(product)) as ProductDTO} ai={{ configured: aiConfigured(), model: aiConfig().model }} />;
}
