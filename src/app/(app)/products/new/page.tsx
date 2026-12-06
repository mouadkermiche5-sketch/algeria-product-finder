import { requirePageUser } from "@/server/auth";
import { listCategories } from "@/server/services/categories";
import { getSettings } from "@/server/services/settings";
import { ProductForm } from "@/components/product-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add product" };

export default async function NewProduct() {
  const user = await requirePageUser();
  const [categories, settings] = await Promise.all([listCategories(user.id), getSettings(user.id)]);
  return <ProductForm categories={categories} settings={settings} />;
}
