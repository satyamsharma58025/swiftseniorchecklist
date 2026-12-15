import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { UserRound } from "lucide-react";

import { authOptions } from "@/auth";
import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { prisma } from "@/lib/prisma";
import { UserAccountForm } from "@/app/account/_components/UserAccountForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account" };

export default async function AccountPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user.id) redirect("/login?callbackUrl=/account");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true, role: true },
  });
  if (!user) redirect("/login?callbackUrl=/account");

  return (
    <AdminPageShell eyebrow="Account" title="Profile & security" description="Change your profile details and password. Authorization changes are managed by a manager." accent="bg-cyber-cyan" icon={UserRound}>
      <UserAccountForm user={{ name: user.name, loginId: user.email, role: user.role }} />
    </AdminPageShell>
  );
}
