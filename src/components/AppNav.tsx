import { getServerSession } from "next-auth/next";

import { authOptions } from "@/auth";
import { AppNavigation } from "@/components/AppNavigation";
import { TopMarquee } from "@/components/TopMarquee";
import { istDateKey } from "@/lib/dates";
import { canAccessManageMenu } from "@/lib/route-access";
import type { NavRole } from "@/lib/nav-config";

export async function AppNav() {
  const session = await getServerSession(authOptions);
  const role = session?.user?.role ?? null;

  return (
    <>
      <TopMarquee />
      <AppNavigation
        date={istDateKey()}
        signedIn={Boolean(session)}
        canManage={canAccessManageMenu(role)}
        role={role as NavRole | null}
        userLabel={session?.user?.name ?? session?.user?.email ?? "Account"}
      />
    </>
  );
}