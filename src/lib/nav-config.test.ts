import { describe, expect, it } from "vitest";

import { navItemsForRole } from "@/lib/nav-config";
import { classifyRoute } from "@/lib/route-access";

describe("nav config", () => {
  it("filters management destinations by role", () => {
    const seniorItems = navItemsForRole("SENIOR");
    const managerItems = navItemsForRole("MANAGER");

    expect(seniorItems.some((item) => item.href === "/admin/onboarding")).toBe(false);
    expect(seniorItems.some((item) => item.href === "/admin/readiness")).toBe(true);
    expect(managerItems.some((item) => item.href === "/admin/onboarding")).toBe(true);
  });

  it("keeps nav visibility aligned with route policy", () => {
    for (const role of ["MANAGER", "SENIOR", "EMPLOYEE"] as const) {
      for (const item of navItemsForRole(role)) {
        expect(classifyRoute(item.href).allowedRoles).toContain(role);
      }
    }
  });
});
