export type RouteRole = "MANAGER" | "SENIOR" | "EMPLOYEE";

export type RoutePolicy = {
  requiresAuth: boolean;
  allowedRoles: RouteRole[];
};

export function requireRole(role: string | null | undefined, allowedRoles: RouteRole[]): boolean {
  const normalized = String(role ?? "EMPLOYEE").toUpperCase();
  return allowedRoles.includes(normalized as RouteRole);
}

export function canAccessManageMenu(role: string | null | undefined): boolean {
  return requireRole(role, classifyRoute("/admin/employees").allowedRoles);
}

export function classifyRoute(pathname: string, method = "GET"): RoutePolicy {
  const normalized = (pathname ?? "/").trim();
  const httpMethod = method.toUpperCase();

  if (
    normalized === "/login" ||
    normalized.startsWith("/api/auth/") ||
    normalized.startsWith("/_next") ||
    normalized === "/favicon.ico" ||
    normalized.startsWith("/api/cron/") ||
    normalized.startsWith("/api/integrations/") ||
    // n8n logs WhatsApp sends here; the route enforces x-cron-secret itself.
    normalized === "/api/notifications/log" ||
    normalized.startsWith("/api/webhooks/whatsapp")
  ) {
    return { requiresAuth: false, allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] };
  }

  // Creating sign-ins is manager-only (stricter than the rest of /admin).
  if (
    normalized === "/admin/users" ||
    normalized.startsWith("/admin/users/") ||
    normalized === "/api/admin/users" ||
    normalized.startsWith("/api/admin/users/")
  ) {
    return { requiresAuth: true, allowedRoles: ["MANAGER"] };
  }

  // Editing task schedules is manager-only. Must stay above the broader /manager rule below.
  if (
    normalized === "/manager/tasks" ||
    normalized.startsWith("/manager/tasks/") ||
    normalized === "/api/manager/tasks" ||
    normalized.startsWith("/api/manager/tasks/")
  ) {
    return { requiresAuth: true, allowedRoles: ["MANAGER"] };
  }

  if (normalized === "/manager" || normalized.startsWith("/manager/")) {
    return { requiresAuth: true, allowedRoles: ["MANAGER", "SENIOR"] };
  }

  if (
    normalized === "/admin" ||
    normalized.startsWith("/admin/") ||
    normalized === "/api/admin" ||
    normalized.startsWith("/api/admin/")
  ) {
    return { requiresAuth: true, allowedRoles: ["MANAGER", "SENIOR"] };
  }

  if (normalized.startsWith("/api/checklist/item/") && httpMethod !== "GET") {
    return { requiresAuth: true, allowedRoles: ["MANAGER", "SENIOR"] };
  }

  if (normalized.startsWith("/api/queue/") && httpMethod === "POST") {
    return { requiresAuth: true, allowedRoles: ["MANAGER", "SENIOR"] };
  }

  if (
    normalized === "/dashboard" ||
    normalized.startsWith("/checklist/") ||
    normalized.startsWith("/queue/") ||
    normalized === "/tracker" ||
    normalized === "/escalations" ||
    normalized.startsWith("/employees/scorecard") ||
    normalized.startsWith("/api/dashboard/") ||
    normalized.startsWith("/api/checklist/") ||
    normalized.startsWith("/api/queue/")
  ) {
    return { requiresAuth: true, allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] };
  }

  if (normalized.startsWith("/api/")) {
    return { requiresAuth: true, allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] };
  }

  return { requiresAuth: true, allowedRoles: ["MANAGER", "SENIOR", "EMPLOYEE"] };
}
