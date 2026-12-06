import { requireUser } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { productUpdateSchema } from "@/lib/validation";
import { deleteProduct, getProduct, updateProduct } from "@/server/services/products";

type P = { id: string };

export const GET = handle<P>(async (_req, { params }) => json(await getProduct((await requireUser()).id, params.id)));

export const PATCH = handle<P>(async (req, { params }) => {
  const user = await requireUser();
  return json(await updateProduct(user.id, params.id, await parseBody(req, productUpdateSchema)));
});

export const DELETE = handle<P>(async (_req, { params }) => {
  await deleteProduct((await requireUser()).id, params.id);
  return json({ ok: true });
});
