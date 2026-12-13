import { describe, expect, it } from "vitest";

import { navItemsForRole } from "@/lib/nav-config";

describe("nav config", () => {
  it("filters management destinations by role", () => {
    const seniorItems = navItemsForRole("SENIOR");
    const managerItems = navItemsForRole("MANAGER");

    expect(seniorItems.some((item) => item.href === "/admin/onboarding")).toBe(false);
    expect(seniorItems.some((item) => item.href === "/admin/readiness")).toBe(true);
    expect(managerItems.some((item) => item.href === "/admin/onboarding")).toBe(true);
  });
});
