import dotenv from "dotenv";

dotenv.config();

const DEFAULT_JWT_SECRET = "bootcampos-dev-secret-change-in-production";
const DEFAULT_CERT_KEY = "bootcampos-certificate-hmac-secret-2026";

export const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  jwtSecret: process.env.JWT_SECRET || DEFAULT_JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  cookieName: "bootcamp_session",
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10,
  certificateSigningKey:
    process.env.CERTIFICATE_SIGNING_KEY || DEFAULT_CERT_KEY,
} as const;

/**
 * Validates that strong custom secrets and PostgreSQL URL are set in production.
 */
export function assertProductionConfig(): void {
  if (env.nodeEnv !== "production") return;

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be configured in production.");
  }
  if (env.jwtSecret === DEFAULT_JWT_SECRET || env.jwtSecret.length < 32) {
    throw new Error(
      "JWT_SECRET must be set to a strong secret (>= 32 characters) in production."
    );
  }
  if (
    env.certificateSigningKey === DEFAULT_CERT_KEY ||
    env.certificateSigningKey.length < 32
  ) {
    throw new Error(
      "CERTIFICATE_SIGNING_KEY must be set to a strong secret (>= 32 characters) in production."
    );
  }
}
