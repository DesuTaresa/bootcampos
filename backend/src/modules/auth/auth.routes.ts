import { NextFunction, Request, Response, Router } from "express";
import { validateBody } from "../../middleware/validate.middleware";
import { authRateLimiter } from "../../middleware/rateLimit.middleware";
import { requireAuth } from "../../middleware/auth.middleware";
import { clearSessionCookie, setSessionCookie } from "../../lib/jwt";
import { recordAuditLog } from "../../lib/audit";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "./auth.schema";
import {
  changeUserPassword,
  getAuthenticatedUserProfile,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
  verifyEmailToken,
} from "./auth.service";

export const authRouter = Router();

authRouter.post(
  "/register",
  authRateLimiter,
  validateBody(registerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await registerUser(req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Registration successful. Please verify your email address.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

authRouter.post(
  "/login",
  authRateLimiter,
  validateBody(loginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { user, token } = await loginUser(req.body, req.ip);
      setSessionCookie(res, token);

      return res.status(200).json({
        success: true,
        message: "Authenticated successfully.",
        data: { user, token },
      });
    } catch (err) {
      return next(err);
    }
  }
);

authRouter.post(
  "/logout",
  async (req: Request, res: Response) => {
    clearSessionCookie(res);
    if (req.user?.id) {
      await recordAuditLog({
        userId: req.user.id,
        action: "USER_LOGOUT",
        entity: "User",
        entityId: req.user.id,
        ipAddress: req.ip,
      });
    }
    return res.status(200).json({
      success: true,
      message: "Logged out successfully.",
    });
  }
);

authRouter.get(
  "/me",
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await getAuthenticatedUserProfile(req.user!.id);
      return res.status(200).json({
        success: true,
        data: { user: profile },
      });
    } catch (err) {
      return next(err);
    }
  }
);

authRouter.post(
  "/verify-email",
  authRateLimiter,
  validateBody(verifyEmailSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await verifyEmailToken(req.body.token, req.ip);
      return res.status(200).json({
        success: true,
        message: "Email verified successfully.",
        data: { user },
      });
    } catch (err) {
      return next(err);
    }
  }
);

authRouter.post(
  "/forgot-password",
  authRateLimiter,
  validateBody(forgotPasswordSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await requestPasswordReset(req.body, req.ip);
      return res.status(200).json({
        success: true,
        message:
          "If an active account matches that email, password reset instructions have been issued.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);

authRouter.post(
  "/reset-password",
  authRateLimiter,
  validateBody(resetPasswordSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await resetPasswordWithToken(req.body, req.ip);
      return res.status(200).json({
        success: true,
        message: "Password has been reset successfully.",
      });
    } catch (err) {
      return next(err);
    }
  }
);

authRouter.post(
  "/change-password",
  requireAuth,
  validateBody(changePasswordSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await changeUserPassword(req.user!.id, req.body, req.ip);
      return res.status(200).json({
        success: true,
        message: "Password changed successfully.",
      });
    } catch (err) {
      return next(err);
    }
  }
);
