import { prisma } from "@/server/db";
import { ApiError, clientIp, handle, json, parseBody, rateLimit } from "@/server/http";
import { hashPassword, startSession, verifyPassword } from "@/server/auth";
import { loginSchema } from "@/lib/validation";

// A genuine bcrypt hash of a random string, used to keep response time equal for unknown emails.
let dummy: Promise<string> | undefined;
const dummyHash = () => (dummy ??= hashPassword(crypto.randomUUID()));

export const POST = handle(async (req) => {
  const { email, password } = await parseBody(req, loginSchema);
  rateLimit(`login:${clientIp(req)}:${email}`, 10, 15 * 60 * 1000);
  const user = await prisma.user.findUnique({ where: { email } });
  const ok = await verifyPassword(password, user?.passwordHash ?? (await dummyHash()));
  if (!user || !ok) throw new ApiError(401, "Invalid email or password");
  await startSession(user.id);
  return json({ user: { id: user.id, email: user.email, name: user.name } });
});
