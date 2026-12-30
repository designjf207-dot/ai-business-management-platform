import type { ResourceName } from "@/lib/types";

export type UserRole =
  | "owner"
  | "admin"
  | "manager"
  | "sales"
  | "finance"
  | "support"
  | "viewer";

export type Permission =
  | "company:manage"
  | "platform:manage"
  | "automation:run"
  | "clients:read"
  | "clients:write"
  | "clients:delete"
  | "orders:read"
  | "orders:write"
  | "orders:delete"
  | "invoices:read"
  | "invoices:write"
  | "invoices:delete"
  | "conversations:read"
  | "conversations:write"
  | "conversations:delete"
  | "appointments:read"
  | "appointments:write"
  | "appointments:delete"
  | "tasks:read"
  | "tasks:write"
  | "tasks:delete";

const ALL_PERMISSIONS: Permission[] = [
  "company:manage",
  "automation:run",
  "clients:read",
  "clients:write",
  "clients:delete",
  "orders:read",
  "orders:write",
  "orders:delete",
  "invoices:read",
  "invoices:write",
  "invoices:delete",
  "conversations:read",
  "conversations:write",
  "conversations:delete",
  "appointments:read",
  "appointments:write",
  "appointments:delete",
  "tasks:read",
  "tasks:write",
  "tasks:delete",
];

const ROLE_MATRIX: Record<UserRole, Permission[]> = {
  owner: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS,
  manager: ALL_PERMISSIONS.filter((p) => p !== "company:manage"),
  sales: [
    "clients:read",
    "clients:write",
    "orders:read",
    "orders:write",
    "invoices:read",
    "conversations:read",
    "conversations:write",
    "appointments:read",
    "appointments:write",
    "tasks:read",
    "tasks:write",
  ],
  finance: [
    "clients:read",
    "orders:read",
    "invoices:read",
    "invoices:write",
    "invoices:delete",
    "tasks:read",
    "tasks:write",
  ],
  support: [
    "clients:read",
    "clients:write",
    "orders:read",
    "conversations:read",
    "conversations:write",
    "appointments:read",
    "appointments:write",
    "tasks:read",
    "tasks:write",
  ],
  viewer: [
    "clients:read",
    "orders:read",
    "invoices:read",
    "conversations:read",
    "appointments:read",
    "tasks:read",
  ],
};

export function normalizeRole(role: string | null | undefined): UserRole {
  const lower = (role || "owner").toLowerCase();
  if (lower in ROLE_MATRIX) return lower as UserRole;
  return "viewer";
}

export function hasPermission(role: string | null | undefined, permission: Permission): boolean {
  const normalized = normalizeRole(role);
  if (permission === "platform:manage") return false;
  return ROLE_MATRIX[normalized].includes(permission);
}

export function resourcePermission(
  resource: ResourceName,
  action: "read" | "write" | "delete",
): Permission {
  return `${resource}:${action}` as Permission;
}

/**
 * Checks whether a user is allowed to modify platform-wide Meta credentials.
 * - Always denies the demo user.
 * - If PLATFORM_ADMIN_EMAILS is configured (comma-separated), requires an exact match.
 * - Otherwise requires role === "owner" (never allows non-owner/support/viewer roles).
 */
export function canManagePlatformSettings(user: {
  email: string;
  role: string;
}): boolean {
  const email = user.email.trim().toLowerCase();
  if (email === "demo@mudir.ai") return false;

  const configuredAdmins = (process.env.PLATFORM_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (configuredAdmins.length > 0) {
    return configuredAdmins.includes(email);
  }
  return normalizeRole(user.role) === "owner";
}

export function assertPermission(role: string | null | undefined, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new Error("FORBIDDEN");
  }
}
