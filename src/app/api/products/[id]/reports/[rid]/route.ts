import { requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { deleteAiReport } from "@/server/services/ai-report";

export const DELETE = handle<{ id: string; rid: string }>(async (_req, { params }) => {
  await deleteAiReport((await requireUser()).id, params.id, params.rid);
  return json({ ok: true });
});
