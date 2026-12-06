import { requireUser } from "@/server/auth";
import { handle, json, rateLimit } from "@/server/http";
import { createAiReport, listAiReports } from "@/server/services/ai-report";

export const GET = handle<{ id: string }>(async (_req, { params }) => json({ reports: await listAiReports((await requireUser()).id, params.id) }));

export const POST = handle<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  rateLimit(`ai:${user.id}`, 20, 60 * 60 * 1000); // protect the API budget
  return json({ report: await createAiReport(user.id, params.id) }, 201);
});
