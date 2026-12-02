import { NextFunction, Request, Response } from "express";
import { RoleType } from "@prisma/client";
import { env } from "../config/env";
import { verifyAccessToken } from "../lib/jwt";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import { prisma } from "../lib/prisma";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  roles: RoleType[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[env.cookieName];
  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }

  return null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new UnauthorizedError("Authentication token is missing"));
    }

    const payload = verifyAccessToken(token);
    if (!payload) {
      return next(new UnauthorizedError("Invalid or expired session token"));
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        roles: {
          include: {
            role: true,
          },
        },
      },
    });

    if (!dbUser || !dbUser.isActive) {
      return next(new UnauthorizedError("Account is inactive or no longer exists"));
    }

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      roles: dbUser.roles.map((ur) => ur.role.name),
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles: RoleType[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError("Authentication required"));
    }

    const userRoles = req.user.roles;
    if (userRoles.includes(RoleType.SUPER_ADMIN)) {
      return next();
    }

    const hasPermission = allowedRoles.some((role) => userRoles.includes(role));
    if (!hasPermission) {
      return next(
        new ForbiddenError("Insufficient permissions to access this resource")
      );
    }

    return next();
  };
}
