import { requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";

export const GET = handle(async () => json({ user: await requireUser() }));
