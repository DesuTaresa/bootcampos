import { RoleType } from "@prisma/client";

export interface SanitizedUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  phone: string | null;
  isActive: boolean;
  isVerified: boolean;
  roles: RoleType[];
  createdAt: Date;
}

export function sanitizeUser(user: {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  phone: string | null;
  isActive: boolean;
  isVerified: boolean;
  createdAt: Date;
  roles: Array<{ role: { name: RoleType } }>;
}): SanitizedUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    phone: user.phone,
    isActive: user.isActive,
    isVerified: user.isVerified,
    roles: user.roles.map((r) => r.role.name),
    createdAt: user.createdAt,
  };
}
