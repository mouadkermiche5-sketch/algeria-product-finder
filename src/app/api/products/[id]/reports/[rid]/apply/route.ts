import { z } from "zod";
import { requireUser } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { applyAiReport } from "@/server/services/ai-report";

const schema = z.object({
  signals: z.boolean().default(true),
  price: z.boolean().default(true),
  costs: z.boolean().default(false),
  overwriteManual: z.boolean().default(false),
});

export const POST = handle<{ id: string; rid: string }>(async (req, { params }) => {
  const user = await requireUser();
  return json(await applyAiReport(user.id, params.id, params.rid, await parseBody(req, schema)));
});
