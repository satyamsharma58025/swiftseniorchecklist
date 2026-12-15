import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";

import { authOptions } from "@/auth";
import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { DataTable } from "@/components/ui/DataTable";
import { PageEmptyState } from "@/components/ui/PageEmptyState";
import { ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";

import { CreateUserForm } from "./_components/CreateUserForm";
import { UserEditButton } from "./_components/UserEditButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users" };

export default async function AdminUsersPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login?callbackUrl=/admin/users");
  if (session.user.role !== "MANAGER") redirect("/dashboard");

  const users: {
    id: string;
    name: string;
    email: string;
    role: "MANAGER" | "SENIOR" | "EMPLOYEE";
    phone: string | null;
    passwordResetRequestedAt: Date | null;
    createdAt: Date;
  }[] = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, role: true, phone: true, passwordResetRequestedAt: true, createdAt: true },
  });

  return (
    <AdminPageShell eyebrow="Access" title="Users" description="Create users, edit names and user ids, change authorization roles, and reset passwords." accent="bg-sun-yellow" icon={ShieldCheck}>
      <CreateUserForm />
      <DataTable
        columns={[
          { key: "name", label: "Name", sortable: true },
          { key: "email", label: "User id", sortable: true },
          { key: "role", label: "Authorization", sortable: true },
          { key: "reset", label: "Password reset" },
          { key: "created", label: "Created", sortable: true },
          { key: "actions", label: "Actions" },
        ]}
        rows={users.map((user) => ({
          id: user.id,
          searchText: `${user.name} ${user.email} ${user.role}`,
          sortValues: { name: user.name, email: user.email, role: user.role, created: user.createdAt.toISOString() },
          cells: [
            <span key="name" className="font-black">{user.name}</span>,
            <span key="email" className="font-mono">{user.email}</span>,
            <span key="role" className="sticker bg-sun-yellow">{user.role}</span>,
            user.passwordResetRequestedAt
              ? <span key="reset" className="sticker bg-hot-pink">Requested {user.passwordResetRequestedAt.toISOString().slice(0, 10)}</span>
              : <span key="reset" className="text-ink/60">No request</span>,
            user.createdAt.toISOString().slice(0, 10),
            <UserEditButton
              key="actions"
              user={{
                id: user.id,
                name: user.name,
                loginId: user.email,
                role: user.role,
                phone: user.phone,
                passwordResetRequestedAt: user.passwordResetRequestedAt?.toISOString() ?? null,
              }}
            />,
          ],
        }))}
        empty={<PageEmptyState title="No users yet" description="Create the first sign-in above." href="/dashboard" actionLabel="Open dashboard" />}
      />
    </AdminPageShell>
  );
}
