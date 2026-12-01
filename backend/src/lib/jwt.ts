import crypto from "crypto";
import jwt, { SignOptions } from "jsonwebtoken";
import { Response } from "express";
import { RoleType } from "@prisma/client";
import { env } from "../config/env";

export interface JwtPayloadUser {
  sub: string;
  email: string;
  name: string;
  roles: RoleType[];
}

export function signAccessToken(user: {
  id: string;
  email: string;
  name: string;
  roles: RoleType[];
}): string {
  const payload: JwtPayloadUser = {
    sub: user.id,
    email: user.email,
    name: user.name,
    roles: user.roles,
  };

  return jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): JwtPayloadUser | null {
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as JwtPayloadUser;
    if (!decoded || !decoded.sub || !Array.isArray(decoded.roles)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    secure: env.nodeEnv === "production",
    sameSite: "lax",
    path: "/",
  });
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}
