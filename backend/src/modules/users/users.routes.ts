import { NextFunction, Request, Response, Router } from "express";
import { RoleType } from "@prisma/client";
import { z } from "zod";
import { requireAuth, requireRole } from "../../middleware/auth.middleware";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware";
import {
  assignRolesSchema,
  createUserByAdminSchema,
  listUsersQuerySchema,
  ListUsersQuery,
  updateMyProfileSchema,
  updateStudentProfileSchema,
  updateTrainerProfileSchema,
  updateUserStatusSchema,
} from "./users.schema";
import {
  assignUserRoles,
  createUserByAdmin,
  getUserById,
  listUsers,
  updateOwnProfile,
  updateStudentProfile,
  updateTrainerProfile,
  updateUserStatus,
} from "./users.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid user ID format"),
});

export const usersRouter = Router();

usersRouter.use(requireAuth);

// Self-profile update for authenticated users
usersRouter.patch(
  "/me/profile",
  validateBody(updateMyProfileSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await updateOwnProfile(req.user!, req.body, req.ip);
      return res.status(200).json({
        success: true,
        message: "Profile updated successfully.",
        data: { user },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Admin: list users with filters & pagination
usersRouter.get(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateQuery(listUsersQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await listUsers(req.query as unknown as ListUsersQuery);
      return res.status(200).json({
        success: true,
        data: { users: result.items },
        meta: result.meta,
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Admin / Super Admin: create user (Super Admin required for ADMIN/SUPER_ADMIN roles)
usersRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateBody(createUserByAdminSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await createUserByAdmin(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "User created successfully.",
        data: { user },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// View single user record (self, admin, or trainer assigned to student's batch)
usersRouter.get(
  "/:id",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await getUserById(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { user },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Admin: activate / deactivate user account
usersRouter.patch(
  "/:id/status",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateParams(idParamSchema),
  validateBody(updateUserStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await updateUserStatus(
        req.user!,
        req.params.id,
        req.body.isActive,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: `User account ${user.isActive ? "activated" : "deactivated"}.`,
        data: { user },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Admin / Super Admin: assign roles
usersRouter.put(
  "/:id/roles",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateParams(idParamSchema),
  validateBody(assignRolesSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await assignUserRoles(
        req.user!,
        req.params.id,
        req.body.roles,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "User roles updated successfully.",
        data: { user },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Student profile update (self or admin)
usersRouter.patch(
  "/:id/student-profile",
  validateParams(idParamSchema),
  validateBody(updateStudentProfileSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await updateStudentProfile(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Student profile updated.",
        data: { studentProfile: profile },
      });
    } catch (err) {
      return next(err);
    }
  }
);

// Trainer profile update (self or admin)
usersRouter.patch(
  "/:id/trainer-profile",
  validateParams(idParamSchema),
  validateBody(updateTrainerProfileSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const profile = await updateTrainerProfile(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Trainer profile updated.",
        data: { trainerProfile: profile },
      });
    } catch (err) {
      return next(err);
    }
  }
);
