import { requirePageUser } from "@/server/auth";
import { listCategories } from "@/server/services/categories";
import { getSettings } from "@/server/services/settings";
import { aiConfig, aiConfigured } from "@/server/ai/client";
import { SettingsView } from "@/components/settings-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePageUser();
  const [settings, categories] = await Promise.all([getSettings(user.id), listCategories(user.id)]);
  return <SettingsView settings={JSON.parse(JSON.stringify(settings))} categories={categories} ai={{ configured: aiConfigured(), model: aiConfig().model }} />;
}
