import { requireUser } from "@/server/auth";
import { handle, json, parseBody, parseQuery } from "@/server/http";
import { listQuerySchema, productCreateSchema } from "@/lib/validation";
import { createProduct, listProducts } from "@/server/services/products";

export const GET = handle(async (req) => {
  const user = await requireUser();
  return json(await listProducts(user.id, parseQuery(req, listQuerySchema)));
});

export const POST = handle(async (req) => {
  const user = await requireUser();
  return json(await createProduct(user.id, await parseBody(req, productCreateSchema)), 201);
});
