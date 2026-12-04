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
  createProjectSchema,
  listByBootcampQuerySchema,
  reviewMilestoneSchema,
  submitMilestoneSchema,
} from "./assessments.schema";
import {
  createProject,
  listProjectsByBootcamp,
  reviewProjectMilestone,
  submitProjectMilestone,
} from "./projects.service";

const milestoneParamSchema = z.object({
  milestoneId: z.string().uuid("Invalid milestoneId format"),
});

const submissionParamSchema = z.object({
  id: z.string().uuid("Invalid submission ID format"),
});

export const projectsRouter = Router();
projectsRouter.use(requireAuth);

projectsRouter.get(
  "/",
  validateQuery(listByBootcampQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const projects = await listProjectsByBootcamp(
        req.user!,
        req.query.bootcampId as string
      );
      return res.status(200).json({
        success: true,
        data: { projects },
      });
    } catch (err) {
      return next(err);
    }
  }
);

projectsRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateBody(createProjectSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const project = await createProject(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Project and milestones created successfully.",
        data: { project },
      });
    } catch (err) {
      return next(err);
    }
  }
);

export const milestonesRouter = Router();
milestonesRouter.use(requireAuth);

milestonesRouter.post(
  "/:milestoneId/submit",
  validateParams(milestoneParamSchema),
  validateBody(submitMilestoneSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const submission = await submitProjectMilestone(
        req.user!,
        req.params.milestoneId,
        req.body,
        req.ip
      );
      return res.status(201).json({
        success: true,
        message: "Milestone deliverable submitted.",
        data: { submission },
      });
    } catch (err) {
      return next(err);
    }
  }
);

milestonesRouter.post(
  "/submissions/:id/review",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(submissionParamSchema),
  validateBody(reviewMilestoneSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await reviewProjectMilestone(
        req.user!,
        req.params.id,
        req.body,
        req.ip
      );
      return res.status(200).json({
        success: true,
        message: "Milestone review recorded.",
        data: result,
      });
    } catch (err) {
      return next(err);
    }
  }
);
