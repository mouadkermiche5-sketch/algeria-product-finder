import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { prisma } from "@/server/db";
import { AuthForm } from "@/components/auth-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create account" };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/");
  const users = await prisma.user.count();
  if (users > 0 && process.env.ALLOW_REGISTRATION !== "true") redirect("/login");
  return <AuthForm mode="register" firstRun={users === 0} />;
}
