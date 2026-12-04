import { EnrollmentStatus, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import { ForbiddenError, NotFoundError } from "../../lib/errors";
import {
  CreateCourseInput,
  CreateLessonInput,
  CreateModuleInput,
  UpdateCourseInput,
  UpdateLessonInput,
  UpdateModuleInput,
} from "./curriculum.schema";

export async function assertBootcampReadAccess(
  actor: AuthenticatedUser,
  bootcampId: string
): Promise<void> {
  if (hasAdminAccess(actor.roles)) return;

  const [trainerAccess, studentAccess] = await Promise.all([
    actor.roles.includes(RoleType.TRAINER)
      ? prisma.trainerAssignment.findFirst({
          where: {
            userId: actor.id,
            batch: { bootcampId },
          },
        })
      : null,
    prisma.enrollment.findFirst({
      where: {
        userId: actor.id,
        status: { in: [EnrollmentStatus.ACTIVE, EnrollmentStatus.COMPLETED] },
        batch: { bootcampId },
      },
    }),
  ]);

  if (!trainerAccess && !studentAccess) {
    throw new ForbiddenError("You do not have access to this bootcamp's curriculum.");
  }
}

export async function assertBootcampWriteAccess(
  actor: AuthenticatedUser,
  bootcampId: string
): Promise<void> {
  if (hasAdminAccess(actor.roles)) return;

  if (actor.roles.includes(RoleType.TRAINER)) {
    const trainerAccess = await prisma.trainerAssignment.findFirst({
      where: {
        userId: actor.id,
        batch: { bootcampId },
      },
    });
    if (trainerAccess) return;
  }

  throw new ForbiddenError(
    "You do not have permission to modify curriculum for this bootcamp."
  );
}

// ============================================================================
// COURSES
// ============================================================================

export async function listCoursesByBootcamp(
  actor: AuthenticatedUser,
  bootcampId: string
) {
  await assertBootcampReadAccess(actor, bootcampId);

  return prisma.course.findMany({
    where: { bootcampId },
    orderBy: { sortOrder: "asc" },
    include: {
      modules: {
        orderBy: { sortOrder: "asc" },
        include: {
          lessons: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              title: true,
              durationMins: true,
              sortOrder: true,
              isMandatory: true,
            },
          },
        },
      },
    },
  });
}

export async function getCourseById(actor: AuthenticatedUser, courseId: string) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      modules: {
        orderBy: { sortOrder: "asc" },
        include: {
          lessons: {
            orderBy: { sortOrder: "asc" },
          },
        },
      },
    },
  });

  if (!course) {
    throw new NotFoundError("Course not found");
  }

  await assertBootcampReadAccess(actor, course.bootcampId);
  return course;
}

export async function createCourse(
  actor: AuthenticatedUser,
  input: CreateCourseInput,
  ipAddress?: string
) {
  const bootcamp = await prisma.bootcamp.findUnique({
    where: { id: input.bootcampId },
  });
  if (!bootcamp) {
    throw new NotFoundError("Bootcamp not found");
  }

  const course = await prisma.course.create({ data: input });

  await recordAuditLog({
    userId: actor.id,
    action: "COURSE_CREATED",
    entity: "Course",
    entityId: course.id,
    metadata: { bootcampId: input.bootcampId, title: course.title },
    ipAddress,
  });

  return course;
}

export async function updateCourse(
  actor: AuthenticatedUser,
  courseId: string,
  input: UpdateCourseInput,
  ipAddress?: string
) {
  const existing = await prisma.course.findUnique({ where: { id: courseId } });
  if (!existing) {
    throw new NotFoundError("Course not found");
  }

  await assertBootcampWriteAccess(actor, existing.bootcampId);

  const updated = await prisma.course.update({
    where: { id: courseId },
    data: input,
  });

  await recordAuditLog({
    userId: actor.id,
    action: "COURSE_UPDATED",
    entity: "Course",
    entityId: courseId,
    ipAddress,
  });

  return updated;
}

export async function deleteCourse(
  actor: AuthenticatedUser,
  courseId: string,
  ipAddress?: string
) {
  const existing = await prisma.course.findUnique({ where: { id: courseId } });
  if (!existing) {
    throw new NotFoundError("Course not found");
  }

  await prisma.course.delete({ where: { id: courseId } });

  await recordAuditLog({
    userId: actor.id,
    action: "COURSE_DELETED",
    entity: "Course",
    entityId: courseId,
    ipAddress,
  });
}

// ============================================================================
// MODULES
// ============================================================================

export async function createModule(
  actor: AuthenticatedUser,
  input: CreateModuleInput,
  ipAddress?: string
) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
  });
  if (!course) {
    throw new NotFoundError("Course not found");
  }

  await assertBootcampWriteAccess(actor, course.bootcampId);

  const created = await prisma.courseModule.create({ data: input });

  await recordAuditLog({
    userId: actor.id,
    action: "MODULE_CREATED",
    entity: "CourseModule",
    entityId: created.id,
    metadata: { courseId: input.courseId, title: created.title },
    ipAddress,
  });

  return created;
}

export async function updateModule(
  actor: AuthenticatedUser,
  moduleId: string,
  input: UpdateModuleInput,
  ipAddress?: string
) {
  const existing = await prisma.courseModule.findUnique({
    where: { id: moduleId },
    include: { course: true },
  });
  if (!existing) {
    throw new NotFoundError("Course module not found");
  }

  await assertBootcampWriteAccess(actor, existing.course.bootcampId);

  const updated = await prisma.courseModule.update({
    where: { id: moduleId },
    data: input,
  });

  await recordAuditLog({
    userId: actor.id,
    action: "MODULE_UPDATED",
    entity: "CourseModule",
    entityId: moduleId,
    ipAddress,
  });

  return updated;
}

export async function deleteModule(
  actor: AuthenticatedUser,
  moduleId: string,
  ipAddress?: string
) {
  const existing = await prisma.courseModule.findUnique({
    where: { id: moduleId },
    include: { course: true },
  });
  if (!existing) {
    throw new NotFoundError("Course module not found");
  }

  await assertBootcampWriteAccess(actor, existing.course.bootcampId);

  await prisma.courseModule.delete({ where: { id: moduleId } });

  await recordAuditLog({
    userId: actor.id,
    action: "MODULE_DELETED",
    entity: "CourseModule",
    entityId: moduleId,
    ipAddress,
  });
}

// ============================================================================
// LESSONS
// ============================================================================

export async function getLessonById(actor: AuthenticatedUser, lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      module: {
        include: {
          course: true,
        },
      },
    },
  });

  if (!lesson) {
    throw new NotFoundError("Lesson not found");
  }

  await assertBootcampReadAccess(actor, lesson.module.course.bootcampId);
  return lesson;
}

export async function createLesson(
  actor: AuthenticatedUser,
  input: CreateLessonInput,
  ipAddress?: string
) {
  const mod = await prisma.courseModule.findUnique({
    where: { id: input.moduleId },
    include: { course: true },
  });
  if (!mod) {
    throw new NotFoundError("Course module not found");
  }

  await assertBootcampWriteAccess(actor, mod.course.bootcampId);

  const lesson = await prisma.lesson.create({ data: input });

  await recordAuditLog({
    userId: actor.id,
    action: "LESSON_CREATED",
    entity: "Lesson",
    entityId: lesson.id,
    metadata: { moduleId: input.moduleId, title: lesson.title },
    ipAddress,
  });

  return lesson;
}

export async function updateLesson(
  actor: AuthenticatedUser,
  lessonId: string,
  input: UpdateLessonInput,
  ipAddress?: string
) {
  const existing = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: { module: { include: { course: true } } },
  });
  if (!existing) {
    throw new NotFoundError("Lesson not found");
  }

  await assertBootcampWriteAccess(actor, existing.module.course.bootcampId);

  const updated = await prisma.lesson.update({
    where: { id: lessonId },
    data: input,
  });

  await recordAuditLog({
    userId: actor.id,
    action: "LESSON_UPDATED",
    entity: "Lesson",
    entityId: lessonId,
    ipAddress,
  });

  return updated;
}

export async function deleteLesson(
  actor: AuthenticatedUser,
  lessonId: string,
  ipAddress?: string
) {
  const existing = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: { module: { include: { course: true } } },
  });
  if (!existing) {
    throw new NotFoundError("Lesson not found");
  }

  await assertBootcampWriteAccess(actor, existing.module.course.bootcampId);

  await prisma.lesson.delete({ where: { id: lessonId } });

  await recordAuditLog({
    userId: actor.id,
    action: "LESSON_DELETED",
    entity: "Lesson",
    entityId: lessonId,
    ipAddress,
  });
}
