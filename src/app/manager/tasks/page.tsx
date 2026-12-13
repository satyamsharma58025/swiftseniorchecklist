import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Task schedules" };

export default function ManagerTasksPage() {
  redirect("/admin/tasks?tab=schedules");
  return <PageHeader><p>Redirecting to task schedules…</p></PageHeader>;
}
