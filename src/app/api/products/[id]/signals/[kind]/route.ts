import { requireUser } from "@/server/auth";
import { ApiError, handle, json } from "@/server/http";
import { SIGNAL_KINDS, type SignalKindValue } from "@/lib/constants";
import { deleteSignal } from "@/server/services/products";

export const DELETE = handle<{ id: string; kind: string }>(async (_req, { params }) => {
  const user = await requireUser();
  if (!SIGNAL_KINDS.includes(params.kind as SignalKindValue)) throw new ApiError(400, "Unknown signal kind");
  return json(await deleteSignal(user.id, params.id, params.kind as SignalKindValue));
});
