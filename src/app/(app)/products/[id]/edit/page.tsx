import { notFound } from "next/navigation";
import { requirePageUser } from "@/server/auth";
import { ApiError } from "@/server/http";
import { listCategories } from "@/server/services/categories";
import { getProduct } from "@/server/services/products";
import { getSettings } from "@/server/services/settings";
import { ProductForm } from "@/components/product-form";
import type { ProductDTO } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit product" };

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePageUser();
  const product = await getProduct(user.id, id).catch((e) => { if (e instanceof ApiError && e.status === 404) notFound(); throw e; });
  const [categories, settings] = await Promise.all([listCategories(user.id), getSettings(user.id)]);
  return <ProductForm product={JSON.parse(JSON.stringify(product)) as ProductDTO} categories={categories} settings={JSON.parse(JSON.stringify(settings))} />;
}
