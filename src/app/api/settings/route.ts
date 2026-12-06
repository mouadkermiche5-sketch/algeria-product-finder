import { requireUser } from "@/server/auth";
import { handle, json, parseBody } from "@/server/http";
import { settingsSchema } from "@/lib/validation";
import { getSettings, updateSettings } from "@/server/services/settings";

export const GET = handle(async () => json(await getSettings((await requireUser()).id)));

export const PUT = handle(async (req) => {
  const user = await requireUser();
  return json(await updateSettings(user.id, await parseBody(req, settingsSchema)));
});
