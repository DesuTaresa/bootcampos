import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:3000",
  jwtSecret:
    process.env.JWT_SECRET || "bootcampos-dev-secret-change-in-production",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  cookieName: "bootcamp_session",
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10,
  certificateSigningKey:
    process.env.CERTIFICATE_SIGNING_KEY ||
    "bootcampos-certificate-hmac-secret-2026",
} as const;
