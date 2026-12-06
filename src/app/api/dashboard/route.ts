import { requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { getDashboard } from "@/server/services/dashboard";
import { getSettings } from "@/server/services/settings";

export const GET = handle(async () => {
  const user = await requireUser();
  const [dashboard, settings] = await Promise.all([getDashboard(user.id), getSettings(user.id)]);
  return json({ ...dashboard, rateConfirmed: settings.rateConfirmed });
});
