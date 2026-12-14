import { UserRoundPlus } from "lucide-react";

import { OnboardingWizard } from "@/app/admin/onboarding/_components/OnboardingWizard";
import { AdminPageShell } from "@/components/ui/AdminPageShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Onboarding" };

export default function AdminOnboardingPage() {
  const enabled = process.env.ENABLE_ONBOARDING_WIZARD === "true";
  return (
    <AdminPageShell eyebrow="Onboarding" title="Job-description onboarding" description="Enter employees and tasks manually, review the dry run, then activate safely." accent="bg-electric-lime" icon={UserRoundPlus}>
      {enabled ? <OnboardingWizard /> : <p className="border-[3px] border-ink bg-sun-yellow p-5 font-bold">The onboarding wizard is disabled. Set ENABLE_ONBOARDING_WIZARD=true for a manager-only rollout.</p>}
    </AdminPageShell>
  );
}
