import { prisma } from "@/server/db";
import { ApiError, clientIp, handle, json, parseBody, rateLimit } from "@/server/http";
import { hashPassword, startSession } from "@/server/auth";
import { registerSchema } from "@/lib/validation";
import { seedCategories } from "@/server/services/categories";

export const POST = handle(async (req) => {
  rateLimit(`register:${clientIp(req)}`, 10, 60 * 60 * 1000);
  const input = await parseBody(req, registerSchema);
  const existing = await prisma.user.count();
  // The first account can always be created; after that registration must be enabled explicitly.
  if (existing > 0 && process.env.ALLOW_REGISTRATION !== "true") throw new ApiError(403, "Registration is disabled on this server");
  if (await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } })) throw new ApiError(409, "An account with this email already exists");
  const user = await prisma.user.create({
    data: { email: input.email, name: input.name, passwordHash: await hashPassword(input.password), settings: { create: {} } },
    select: { id: true, email: true, name: true },
  });
  await seedCategories(user.id);
  await startSession(user.id);
  return json({ user }, 201);
});
