import { prisma } from "../db";
import { ApiError } from "../http";
import { DEFAULT_CATEGORIES } from "@/lib/constants";

export async function listCategories(ownerId: string) {
  const cats = await prisma.category.findMany({ where: { ownerId }, orderBy: { name: "asc" }, include: { _count: { select: { products: true } } } });
  return cats.map(({ _count, ...c }) => ({ ...c, productCount: _count.products }));
}

export async function seedCategories(ownerId: string) {
  await prisma.category.createMany({ data: DEFAULT_CATEGORIES.map((c) => ({ ...c, ownerId })), skipDuplicates: true });
}

export async function createCategory(ownerId: string, data: { name: string; nameAr?: string | null }) {
  return prisma.category.create({ data: { ownerId, name: data.name, nameAr: data.nameAr ?? null } });
}

export async function updateCategory(ownerId: string, id: string, data: { name: string; nameAr?: string | null }) {
  const r = await prisma.category.updateMany({ where: { id, ownerId }, data: { name: data.name, nameAr: data.nameAr ?? null } });
  if (r.count === 0) throw new ApiError(404, "Category not found");
}

export async function deleteCategory(ownerId: string, id: string) {
  const r = await prisma.category.deleteMany({ where: { id, ownerId } });
  if (r.count === 0) throw new ApiError(404, "Category not found");
}
