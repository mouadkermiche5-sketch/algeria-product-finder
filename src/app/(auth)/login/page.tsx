import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { prisma } from "@/server/db";
import { AuthForm } from "@/components/auth-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  const users = await prisma.user.count();
  return <AuthForm mode="login" canRegister={users === 0 || process.env.ALLOW_REGISTRATION === "true"} />;
}
