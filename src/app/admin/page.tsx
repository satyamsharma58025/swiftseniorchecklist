import Link from "next/link";
import { CalendarDays, ClipboardList, ShieldCheck, UserRoundPlus, Users } from "lucide-react";

import { AdminPageShell } from "@/components/ui/AdminPageShell";
import { authOptions } from "@/auth";
import { dbDate, istDateKey } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin console" };

const actions = [
  { href: "/admin/employees", label: "Manage employees", description: "Add, edit, archive, restore, or delete employees.", icon: Users },
  { href: "/admin/tasks", label: "Manage tasks", description: "Create, edit, activate, deactivate, or delete tasks.", icon: ClipboardList },
  { href: "/admin/onboarding", label: "Onboard employee + tasks", description: "Review a job description and activate employees and tasks safely.", icon: UserRoundPlus },
  { href: "/admin/readiness", label: "Check dispatch readiness", description: "Find missing phones, tasks, or schedule blockers.", icon: ShieldCheck },
  { href: "/admin/holidays", label: "Manage holidays", description: "Maintain dates that pause daily recurring work.", icon: CalendarDays },
] as const;

export default async function AdminDashboardPage() {
  const session = await getServerSession(authOptions);
  const canManageUsers = session?.user.role === "MANAGER";
  const canManageOnboarding = session?.user.role === "MANAGER";
  const [employeeCount, activeTaskCount, todayChecklistCount, userCount] = await Promise.all([
    prisma.employee.count(),
    prisma.taskMaster.count({ where: { active: true } }),
    prisma.dailyChecklistItem.count({ where: { date: dbDate(istDateKey()) } }),
    prisma.user.count(),
  ]);

  return (
    <AdminPageShell
      eyebrow="Admin"
      title="Admin console"
      description="Manage the roster, task master, onboarding, calendar, access, and dispatch readiness from one place."
      accent="bg-cyber-cyan"
      icon={ShieldCheck}
    >
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Employees", employeeCount],
          ["Active tasks", activeTaskCount],
          ["Today's checklist", todayChecklistCount],
          ["User accounts", userCount],
        ].map(([label, count]) => (
          <div key={label} className="neo-border bg-white p-4 neo-shadow-sm">
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-ink/70">{label}</p>
            <p className="brand-display mt-2 text-4xl">{count}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {actions.filter((action) => action.href !== "/admin/onboarding" || canManageOnboarding).map((action) => (
          <Link
            key={action.href}
            href={action.href}
            className="neo-press neo-border bg-white p-5 text-ink neo-shadow-sm hover:bg-paper"
          >
            <action.icon aria-hidden="true" size={24} />
            <p className="mt-4 text-lg font-black">{action.label}</p>
            <p className="mt-1 text-sm text-ink/75">{action.description}</p>
          </Link>
        ))}
        {canManageUsers ? (
          <Link href="/admin/users" className="neo-press neo-border bg-sun-yellow p-5 text-ink neo-shadow-sm">
            <Users aria-hidden="true" size={24} />
            <p className="mt-4 text-lg font-black">Manage users</p>
            <p className="mt-1 text-sm text-ink/75">Create sign-ins and passwords for managers and staff.</p>
          </Link>
        ) : null}
      </section>
    </AdminPageShell>
  );
}
