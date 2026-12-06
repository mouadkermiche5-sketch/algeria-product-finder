import { requireUser } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { signalsPutSchema } from "@/lib/validation";
import { putSignals } from "@/server/services/products";

export const PUT = handle<{ id: string }>(async (req, { params }) => {
  const user = await requireUser();
  const { signals } = await parseBody(req, signalsPutSchema);
  return json(await putSignals(user.id, params.id, signals));
});
