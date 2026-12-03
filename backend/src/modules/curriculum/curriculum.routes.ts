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
  createCourseSchema,
  createLessonSchema,
  createModuleSchema,
  listCoursesQuerySchema,
  updateCourseSchema,
  updateLessonSchema,
  updateModuleSchema,
} from "./curriculum.schema";
import {
  createCourse,
  createLesson,
  createModule,
  deleteCourse,
  deleteLesson,
  deleteModule,
  getCourseById,
  getLessonById,
  listCoursesByBootcamp,
  updateCourse,
  updateLesson,
  updateModule,
} from "./curriculum.service";

const idParamSchema = z.object({
  id: z.string().uuid("Invalid ID format"),
});

// ----------------------------------------------------------------------------
// COURSES ROUTER (/api/courses)
// ----------------------------------------------------------------------------
export const coursesRouter = Router();
coursesRouter.use(requireAuth);

coursesRouter.get(
  "/",
  validateQuery(listCoursesQuerySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courses = await listCoursesByBootcamp(
        req.user!,
        req.query.bootcampId as string
      );
      return res.status(200).json({
        success: true,
        data: { courses },
      });
    } catch (err) {
      return next(err);
    }
  }
);

coursesRouter.get(
  "/:id",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const course = await getCourseById(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { course },
      });
    } catch (err) {
      return next(err);
    }
  }
);

coursesRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateBody(createCourseSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const course = await createCourse(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Course created successfully.",
        data: { course },
      });
    } catch (err) {
      return next(err);
    }
  }
);

coursesRouter.patch(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(updateCourseSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const course = await updateCourse(req.user!, req.params.id, req.body, req.ip);
      return res.status(200).json({
        success: true,
        message: "Course updated successfully.",
        data: { course },
      });
    } catch (err) {
      return next(err);
    }
  }
);

coursesRouter.delete(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteCourse(req.user!, req.params.id, req.ip);
      return res.status(200).json({
        success: true,
        message: "Course deleted successfully.",
      });
    } catch (err) {
      return next(err);
    }
  }
);

// ----------------------------------------------------------------------------
// MODULES ROUTER (/api/modules)
// ----------------------------------------------------------------------------
export const modulesRouter = Router();
modulesRouter.use(requireAuth);

modulesRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateBody(createModuleSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const moduleItem = await createModule(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Course module created successfully.",
        data: { module: moduleItem },
      });
    } catch (err) {
      return next(err);
    }
  }
);

modulesRouter.patch(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(updateModuleSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const moduleItem = await updateModule(req.user!, req.params.id, req.body, req.ip);
      return res.status(200).json({
        success: true,
        message: "Course module updated successfully.",
        data: { module: moduleItem },
      });
    } catch (err) {
      return next(err);
    }
  }
);

modulesRouter.delete(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteModule(req.user!, req.params.id, req.ip);
      return res.status(200).json({
        success: true,
        message: "Course module deleted successfully.",
      });
    } catch (err) {
      return next(err);
    }
  }
);

// ----------------------------------------------------------------------------
// LESSONS ROUTER (/api/lessons)
// ----------------------------------------------------------------------------
export const lessonsRouter = Router();
lessonsRouter.use(requireAuth);

lessonsRouter.get(
  "/:id",
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const lesson = await getLessonById(req.user!, req.params.id);
      return res.status(200).json({
        success: true,
        data: { lesson },
      });
    } catch (err) {
      return next(err);
    }
  }
);

lessonsRouter.post(
  "/",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateBody(createLessonSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const lesson = await createLesson(req.user!, req.body, req.ip);
      return res.status(201).json({
        success: true,
        message: "Lesson created successfully.",
        data: { lesson },
      });
    } catch (err) {
      return next(err);
    }
  }
);

lessonsRouter.patch(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  validateBody(updateLessonSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const lesson = await updateLesson(req.user!, req.params.id, req.body, req.ip);
      return res.status(200).json({
        success: true,
        message: "Lesson updated successfully.",
        data: { lesson },
      });
    } catch (err) {
      return next(err);
    }
  }
);

lessonsRouter.delete(
  "/:id",
  requireRole(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.TRAINER),
  validateParams(idParamSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await deleteLesson(req.user!, req.params.id, req.ip);
      return res.status(200).json({
        success: true,
        message: "Lesson deleted successfully.",
      });
    } catch (err) {
      return next(err);
    }
  }
);
