export type NavRole = "MANAGER" | "SENIOR" | "EMPLOYEE";

export type NavGroup = "Daily work" | "People" | "Tasks" | "Onboarding" | "Calendar" | "Access" | "Reports";

export type NavItem = {
  href: string;
  label: string;
  group: NavGroup;
  allowedRoles: readonly NavRole[];
};

export const NAV_ITEMS: readonly NavItem[] = [
  { href: "/dashboard", label: "Dashboard", group: "Daily work", allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] },
  { href: "/checklist", label: "Checklist", group: "Daily work", allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] },
  { href: "/queue", label: "Queue", group: "Daily work", allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] },
  { href: "/escalations", label: "Escalations", group: "Daily work", allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] },
  { href: "/tracker", label: "Tracker", group: "Daily work", allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] },
  { href: "/account", label: "Account", group: "People", allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] },
  { href: "/admin", label: "Admin", group: "People", allowedRoles: ["MANAGER", "SENIOR"] },
  { href: "/admin/employees", label: "Employees", group: "People", allowedRoles: ["MANAGER", "SENIOR"] },
  { href: "/admin/tasks", label: "Tasks", group: "Tasks", allowedRoles: ["MANAGER", "SENIOR"] },
  { href: "/admin/onboarding", label: "Onboarding", group: "Onboarding", allowedRoles: ["MANAGER"] },
  { href: "/admin/readiness", label: "Readiness", group: "Onboarding", allowedRoles: ["MANAGER", "SENIOR"] },
  { href: "/admin/holidays", label: "Holidays", group: "Calendar", allowedRoles: ["MANAGER", "SENIOR"] },
  { href: "/admin/users", label: "Users", group: "Access", allowedRoles: ["MANAGER"] },
  { href: "/employees/scorecard", label: "Scorecard", group: "Reports", allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] },
];

export function navItemsForRole(role: NavRole): readonly NavItem[] {
  return NAV_ITEMS.filter((item) => item.allowedRoles.includes(role));
}
