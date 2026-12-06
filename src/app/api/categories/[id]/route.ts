import { requireUser } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { categorySchema } from "@/lib/validation";
import { deleteCategory, updateCategory } from "@/server/services/categories";

export const PUT = handle<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  await updateCategory(user.id, params.id, await parseBody(req, categorySchema));
  return json({ ok: true });
});

export const DELETE = handle<{ id: string }>(async (_req, { params }) => {
  await deleteCategory((await requireUser()).id, params.id);
  return json({ ok: true });
});
