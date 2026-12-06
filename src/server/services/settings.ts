import { prisma } from "../db";
import type { z } from "zod";
import type { settingsSchema } from "@/lib/validation";
import { syncAllScores } from "./scoring-sync";

export async function getSettings(userId: string) {
  return prisma.setting.upsert({ where: { userId }, update: {}, create: { userId } });
}

export async function updateSettings(userId: string, input: z.infer<typeof settingsSchema>) {
  const s = await prisma.setting.upsert({
    where: { userId },
    update: { ...input, rateConfirmed: true },
    create: { userId, ...input, rateConfirmed: true },
  });
  // Margins depend on the exchange rate: refresh cached scores.
  await syncAllScores(userId);
  return s;
}
