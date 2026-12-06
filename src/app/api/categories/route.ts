import { requireUser } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { categorySchema } from "@/lib/validation";
import { createCategory, listCategories } from "@/server/services/categories";

export const GET = handle(async () => json({ categories: await listCategories((await requireUser()).id) }));

export const POST = handle(async (req) => {
  const user = await requireUser();
  return json(await createCategory(user.id, await parseBody(req, categorySchema)), 201);
});
