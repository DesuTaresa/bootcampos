import { PrismaClient, RoleType } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding BootcampOS PostgreSQL database...");

  // 1. Seed core roles
  const rolesData: Array<{ name: RoleType; description: string }> = [
    { name: RoleType.SUPER_ADMIN, description: "Full platform administration and settings" },
    { name: RoleType.ADMIN, description: "Bootcamp manager overseeing cohorts and reports" },
    { name: RoleType.TRAINER, description: "Instructor managing classes, attendance, and grading" },
    { name: RoleType.STUDENT, description: "Enrolled learner accessing courses and assessments" },
    { name: RoleType.GUEST, description: "Public visitor exploring programs or applying" },
  ];

  const roleMap = new Map<RoleType, number>();
  for (const r of rolesData) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: r,
    });
    roleMap.set(role.name, role.id);
  }

  // 2. Seed starter accounts (idempotent)
  const adminHash = await bcrypt.hash("Admin@12345", 10);
  const trainerHash = await bcrypt.hash("Trainer@12345", 10);
  const studentHash = await bcrypt.hash("Student@12345", 10);

  const seedUsers: Array<{
    email: string;
    name: string;
    passwordHash: string;
    role: RoleType;
  }> = [
    {
      email: "admin@bootcampos.dev",
      name: "System Super Admin",
      passwordHash: adminHash,
      role: RoleType.SUPER_ADMIN,
    },
    {
      email: "manager@bootcampos.dev",
      name: "Bootcamp Manager",
      passwordHash: adminHash,
      role: RoleType.ADMIN,
    },
    {
      email: "trainer@bootcampos.dev",
      name: "Lead Trainer",
      passwordHash: trainerHash,
      role: RoleType.TRAINER,
    },
    {
      email: "student@bootcampos.dev",
      name: "Sample Student",
      passwordHash: studentHash,
      role: RoleType.STUDENT,
    },
  ];

  const userMap = new Map<string, string>();
  for (const u of seedUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name, isVerified: true, isActive: true },
      create: {
        email: u.email,
        name: u.name,
        passwordHash: u.passwordHash,
        isVerified: true,
        isActive: true,
      },
    });
    userMap.set(u.email, user.id);

    const roleId = roleMap.get(u.role)!;
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId } },
      update: {},
      create: { userId: user.id, roleId },
    });

    if (u.role === RoleType.TRAINER) {
      await prisma.trainerProfile.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          specialization: "Full-Stack TypeScript & PostgreSQL",
          experienceYears: 6,
          bio: "Lead full-stack software engineering instructor.",
        },
      });
    }

    if (u.role === RoleType.STUDENT) {
      await prisma.studentProfile.upsert({
        where: { userId: user.id },
        update: {},
        create: {
          userId: user.id,
          bio: "Bootcamp trainee building full-stack projects.",
        },
      });
    }
  }

  // 3. Seed starter Badges
  const badges = [
    {
      code: "FIRST_STEP",
      name: "First Step",
      description: "Completed your first bootcamp lesson",
      iconUrl: "🎯",
      xpBonus: 10,
    },
    {
      code: "PERFECT_ATTENDANCE",
      name: "Punctuality Ace",
      description: "Maintained 100% on-time live class attendance",
      iconUrl: "⏰",
      xpBonus: 50,
    },
    {
      code: "CODE_WARRIOR",
      name: "Code Warrior",
      description: "Reached 150+ experience points",
      iconUrl: "⚔️",
      xpBonus: 75,
    },
    {
      code: "MASTER_DEVELOPER",
      name: "Master Developer",
      description: "Completed capstone project milestones",
      iconUrl: "👑",
      xpBonus: 150,
    },
  ];

  for (const badge of badges) {
    await prisma.badge.upsert({
      where: { code: badge.code },
      update: {
        name: badge.name,
        description: badge.description,
        iconUrl: badge.iconUrl,
        xpBonus: badge.xpBonus,
      },
      create: badge,
    });
  }

  // 4. Seed sample Bootcamp & Batch
  const bootcamp = await prisma.bootcamp.upsert({
    where: { slug: "full-stack-web-development" },
    update: {},
    create: {
      title: "Full-Stack Web Development",
      slug: "full-stack-web-development",
      description:
        "Immersive software development program covering TypeScript, React/Next.js, Node.js, and PostgreSQL.",
      objectives:
        "Design, build, test, and deploy production-ready full-stack web applications.",
      requirements: "Basic programming familiarity and commitment to live sessions.",
      durationWeeks: 16,
      price: 2400.0,
      isPublished: true,
    },
  });

  const batch = await prisma.batch.upsert({
    where: { code: "FSW-2026-A" },
    update: {},
    create: {
      bootcampId: bootcamp.id,
      name: "Full-Stack Cohort 2026-A",
      code: "FSW-2026-A",
      startDate: new Date("2026-09-01T09:00:00Z"),
      endDate: new Date("2026-12-20T17:00:00Z"),
      maxStudents: 30,
      isActive: true,
    },
  });

  const trainerId = userMap.get("trainer@bootcampos.dev");
  if (trainerId) {
    await prisma.trainerAssignment.upsert({
      where: { userId_batchId: { userId: trainerId, batchId: batch.id } },
      update: { isLead: true },
      create: { userId: trainerId, batchId: batch.id, isLead: true },
    });
  }

  const studentId = userMap.get("student@bootcampos.dev");
  if (studentId) {
    const enrollment = await prisma.enrollment.upsert({
      where: { userId_batchId: { userId: studentId, batchId: batch.id } },
      update: {},
      create: { userId: studentId, batchId: batch.id },
    });

    await prisma.gamificationProfile.upsert({
      where: { enrollmentId: enrollment.id },
      update: {},
      create: { enrollmentId: enrollment.id, currentXP: 0, currentStreakDays: 0 },
    });
  }

  console.log("Database seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
