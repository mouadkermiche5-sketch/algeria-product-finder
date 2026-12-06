import { Suspense } from "react";
import { requirePageUser } from "@/server/auth";
import { listCategories } from "@/server/services/categories";
import { ProductList } from "@/components/product-list";

export const dynamic = "force-dynamic";
export const metadata = { title: "Products" };

export default async function ProductsPage() {
  const user = await requirePageUser();
  const categories = await listCategories(user.id);
  return <Suspense fallback={null}><ProductList categories={categories} /></Suspense>;
}
