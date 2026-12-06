import { requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { aiConfig, aiConfigured } from "@/server/ai/client";

export const GET = handle(async () => {
  await requireUser();
  return json({ configured: aiConfigured(), model: aiConfig().model });
});
