import type { RoleName } from "@/lib/types";

export const ROLES = {
  ADMIN: "Administrator" as RoleName,
  TRANSLATOR: "Penerjemah" as RoleName,
  USER: "Pengguna Biasa" as RoleName,
};

export function canManageUsers(role?: RoleName | null) {
  return role === ROLES.ADMIN;
}

export function canManageMasterData(role?: RoleName | null) {
  return role === ROLES.ADMIN;
}

export function canManageTranslations(role?: RoleName | null) {
  return role === ROLES.ADMIN || role === ROLES.TRANSLATOR;
}

export function canEditMetadata(role?: RoleName | null) {
  return role === ROLES.ADMIN || role === ROLES.TRANSLATOR;
}

export function roleBadgeVariant(
  role?: RoleName | null
): "default" | "secondary" | "outline" {
  if (role === ROLES.ADMIN) return "default";
  if (role === ROLES.TRANSLATOR) return "secondary";
  return "outline";
}
