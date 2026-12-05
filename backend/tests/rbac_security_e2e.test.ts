import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { RoleType } from "@prisma/client";
import { createApp } from "../src/app";
import { signAccessToken } from "../src/lib/jwt";
import { prisma } from "../src/lib/prisma";

const IDS = {
  SUPER_ADMIN: "11111111-1111-4111-8111-111111111111",
  ADMIN: "22222222-2222-4222-8222-222222222222",
  TRAINER_A: "33333333-3333-4333-8333-333333333333",
  TRAINER_B: "33333333-3333-4333-8333-333333333334",
  STUDENT_A: "44444444-4444-4444-8444-444444444444",
  STUDENT_B: "55555555-5555-4555-8555-555555555555",
  GUEST: "66666666-6666-4666-8666-666666666666",
  INACTIVE_USER: "77777777-7777-4777-8777-777777777777",
  BATCH_UNASSIGNED: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  ENROLLMENT_B: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  INVOICE_B: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  SUBMISSION_UNASSIGNED: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
  CLASS_UNASSIGNED: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  BOOTCAMP_ID: "99999999-9999-4999-8999-999999999999",
};

interface MockUserRecord {
  id: string;
  email: string;
  name: string;
  isActive: boolean;
  roles: RoleType[];
}

const MOCK_USERS: Record<string, MockUserRecord> = {
  [IDS.SUPER_ADMIN]: {
    id: IDS.SUPER_ADMIN,
    email: "superadmin@bootcampos.dev",
    name: "Super Admin",
    isActive: true,
    roles: [RoleType.SUPER_ADMIN],
  },
  [IDS.ADMIN]: {
    id: IDS.ADMIN,
    email: "admin@bootcampos.dev",
    name: "Platform Admin",
    isActive: true,
    roles: [RoleType.ADMIN],
  },
  [IDS.TRAINER_A]: {
    id: IDS.TRAINER_A,
    email: "trainera@bootcampos.dev",
    name: "Trainer Alpha",
    isActive: true,
    roles: [RoleType.TRAINER],
  },
  [IDS.TRAINER_B]: {
    id: IDS.TRAINER_B,
    email: "trainerb@bootcampos.dev",
    name: "Trainer Beta",
    isActive: true,
    roles: [RoleType.TRAINER],
  },
  [IDS.STUDENT_A]: {
    id: IDS.STUDENT_A,
    email: "studenta@bootcampos.dev",
    name: "Student Alpha",
    isActive: true,
    roles: [RoleType.STUDENT],
  },
  [IDS.STUDENT_B]: {
    id: IDS.STUDENT_B,
    email: "studentb@bootcampos.dev",
    name: "Student Beta",
    isActive: true,
    roles: [RoleType.STUDENT],
  },
  [IDS.GUEST]: {
    id: IDS.GUEST,
    email: "guest@bootcampos.dev",
    name: "Guest User",
    isActive: true,
    roles: [RoleType.GUEST],
  },
  [IDS.INACTIVE_USER]: {
    id: IDS.INACTIVE_USER,
    email: "inactive@bootcampos.dev",
    name: "Inactive User",
    isActive: false,
    roles: [RoleType.STUDENT],
  },
};

function makeTokenFor(userId: string): string {
  const u = MOCK_USERS[userId];
  return signAccessToken({
    id: u.id,
    email: u.email,
    name: u.name,
    roles: u.roles,
  });
}

async function requestApp(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
  } = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: any }> {
  const app = createApp();
  const server = app.listen(0);

  return new Promise((resolve, reject) => {
    const address = server.address();
    if (!address || typeof address === "string") {
      server.close();
      return reject(new Error("Failed to bind test server"));
    }

    const payload = options.body ? JSON.stringify(options.body) : undefined;
    const req = http.request(
      `http://127.0.0.1:${address.port}${path}`,
      {
        method: options.method || "GET",
        headers: {
          "Content-Type": "application/json",
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
          ...(payload
            ? { "Content-Length": Buffer.byteLength(payload).toString() }
            : {}),
        },
      },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => (raw += chunk));
        res.on("end", () => {
          server.close();
          let parsed: unknown = raw;
          try {
            parsed = JSON.parse(raw);
          } catch {
            // keep text
          }
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: parsed });
        });
      }
    );

    req.on("error", (err) => {
      server.close();
      reject(err);
    });

    if (payload) req.write(payload);
    req.end();
  });
}

async function withMockedPrisma(run: () => Promise<void>) {
  const origUserFind = prisma.user.findUnique.bind(prisma.user);
  const origUserCount = prisma.user.count.bind(prisma.user);
  const origBootcampCount = prisma.bootcamp.count.bind(prisma.bootcamp);
  const origCourseCount = prisma.course.count.bind(prisma.course);
  const origBatchCount = prisma.batch.count.bind(prisma.batch);
  const origEnrollmentFindFirst = prisma.enrollment.findFirst.bind(prisma.enrollment);
  const origEnrollmentFindUnique = prisma.enrollment.findUnique.bind(prisma.enrollment);
  const origEnrollmentFindMany = prisma.enrollment.findMany.bind(prisma.enrollment);
  const origTrainerAssignFindUnique = prisma.trainerAssignment.findUnique.bind(
    prisma.trainerAssignment
  );
  const origClassScheduleFindUnique = prisma.classSchedule.findUnique.bind(
    prisma.classSchedule
  );
  const origSubmissionFindUnique = prisma.submission.findUnique.bind(
    prisma.submission
  );
  const origInvoiceFindUnique = prisma.invoice.findUnique.bind(prisma.invoice);

  (prisma.user as any).findUnique = async (args: any) => {
    const id = args?.where?.id;
    const found = id ? MOCK_USERS[id] : null;
    if (!found) return null;
    return {
      ...found,
      roles: found.roles.map((name, idx) => ({
        role: { id: idx + 1, name },
      })),
    };
  };
  (prisma.user as any).count = async () => 5;
  (prisma.bootcamp as any).count = async () => 1;
  (prisma.course as any).count = async () => 2;
  (prisma.batch as any).count = async () => 2;
  (prisma.enrollment as any).findFirst = async () => null;
  (prisma.enrollment as any).findUnique = async (args: any) => {
    if (args?.where?.id === IDS.ENROLLMENT_B) {
      return {
        id: IDS.ENROLLMENT_B,
        userId: IDS.STUDENT_B,
        batchId: IDS.BATCH_UNASSIGNED,
      };
    }
    return null;
  };
  (prisma.enrollment as any).findMany = async () => [];
  (prisma.trainerAssignment as any).findUnique = async () => null;
  (prisma.classSchedule as any).findUnique = async (args: any) => {
    if (args?.where?.id === IDS.CLASS_UNASSIGNED) {
      return {
        id: IDS.CLASS_UNASSIGNED,
        batchId: IDS.BATCH_UNASSIGNED,
        title: "Unassigned Class",
        batch: {
          code: "UNASSIGNED",
          bootcamp: { minAttendancePct: 80 },
          enrollments: [],
        },
      };
    }
    return null;
  };
  (prisma.submission as any).findUnique = async (args: any) => {
    if (args?.where?.id === IDS.SUBMISSION_UNASSIGNED) {
      return {
        id: IDS.SUBMISSION_UNASSIGNED,
        assignmentId: "aaaaaaaa-1111-4111-8111-111111111111",
        assignment: { id: "a1", maxScore: 100, title: "Test" },
        enrollment: {
          id: IDS.ENROLLMENT_B,
          userId: IDS.STUDENT_B,
          batchId: IDS.BATCH_UNASSIGNED,
        },
      };
    }
    return null;
  };
  (prisma.invoice as any).findUnique = async (args: any) => {
    if (args?.where?.id === IDS.INVOICE_B) {
      return {
        id: IDS.INVOICE_B,
        invoiceNumber: "INV-2026-TEST",
        amount: 2400,
        paidAmount: 0,
        status: "UNPAID",
        enrollment: { userId: IDS.STUDENT_B },
      };
    }
    return null;
  };

  try {
    await run();
  } finally {
    (prisma.user as any).findUnique = origUserFind;
    (prisma.user as any).count = origUserCount;
    (prisma.bootcamp as any).count = origBootcampCount;
    (prisma.course as any).count = origCourseCount;
    (prisma.batch as any).count = origBatchCount;
    (prisma.enrollment as any).findFirst = origEnrollmentFindFirst;
    (prisma.enrollment as any).findUnique = origEnrollmentFindUnique;
    (prisma.enrollment as any).findMany = origEnrollmentFindMany;
    (prisma.trainerAssignment as any).findUnique = origTrainerAssignFindUnique;
    (prisma.classSchedule as any).findUnique = origClassScheduleFindUnique;
    (prisma.submission as any).findUnique = origSubmissionFindUnique;
    (prisma.invoice as any).findUnique = origInvoiceFindUnique;
  }
}

test("Security headers and inactive-account token rejection", async () => {
  await withMockedPrisma(async () => {
    const health = await requestApp("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.headers["x-content-type-options"], "nosniff");
    assert.equal(health.headers["x-powered-by"], undefined);

    const inactiveRes = await requestApp("/api/auth/me", {
      token: makeTokenFor(IDS.INACTIVE_USER),
    });
    assert.equal(inactiveRes.status, 401);
  });
});

test("RBAC matrix across GUEST, STUDENT, TRAINER, ADMIN, and SUPER_ADMIN roles", async () => {
  await withMockedPrisma(async () => {
    const guestToken = makeTokenFor(IDS.GUEST);
    const studentToken = makeTokenFor(IDS.STUDENT_A);
    const trainerToken = makeTokenFor(IDS.TRAINER_A);
    const adminToken = makeTokenFor(IDS.ADMIN);
    const superAdminToken = makeTokenFor(IDS.SUPER_ADMIN);

    // 1. GUEST role blocked from student, trainer, and admin endpoints
    assert.equal(
      (await requestApp("/api/users", { token: guestToken })).status,
      403
    );
    assert.equal(
      (await requestApp("/api/reports/overview", { token: guestToken })).status,
      403
    );
    assert.equal(
      (
        await requestApp("/api/billing/invoices", { token: guestToken })
      ).status,
      403
    );

    // 2. STUDENT role blocked from trainer & admin operations
    for (const [method, path, body] of [
      ["GET", "/api/users", undefined],
      ["GET", "/api/applications", undefined],
      ["GET", "/api/reports/overview", undefined],
      ["GET", "/api/reports/export?format=csv", undefined],
      ["GET", "/api/trainers/performance/me", undefined],
      ["POST", "/api/bootcamps", { title: "Hack", description: "1234567890" }],
      ["POST", "/api/ews/evaluate", {}],
    ] as const) {
      const res = await requestApp(path, {
        method,
        body,
        token: studentToken,
      });
      assert.equal(res.status, 403, `Expected 403 for STUDENT on ${method} ${path}`);
    }

    // 3. TRAINER blocked from Admin operations and viewing peer trainers' metrics
    for (const [method, path] of [
      ["GET", "/api/users"],
      ["GET", "/api/reports/overview"],
      ["GET", "/api/billing/invoices"],
      ["GET", "/api/trainers/performance"],
      ["GET", `/api/trainers/performance/${IDS.TRAINER_B}`],
    ] as const) {
      const res = await requestApp(path, { method, token: trainerToken });
      assert.equal(res.status, 403, `Expected 403 for TRAINER on ${method} ${path}`);
    }

    // 4. ADMIN privilege-escalation guards (restricted to SUPER_ADMIN)
    const adminDeleteBootcamp = await requestApp(
      `/api/bootcamps/${IDS.BOOTCAMP_ID}`,
      { method: "DELETE", token: adminToken }
    );
    assert.equal(adminDeleteBootcamp.status, 403);

    const adminAssignAdminRole = await requestApp(
      `/api/users/${IDS.STUDENT_A}/roles`,
      {
        method: "PUT",
        token: adminToken,
        body: { roles: [RoleType.ADMIN] },
      }
    );
    assert.equal(adminAssignAdminRole.status, 403);

    const adminDeactivateSelf = await requestApp(
      `/api/users/${IDS.ADMIN}/status`,
      {
        method: "PATCH",
        token: adminToken,
        body: { isActive: false },
      }
    );
    assert.equal(adminDeactivateSelf.status, 400);

    const adminDeactivateSuperAdmin = await requestApp(
      `/api/users/${IDS.SUPER_ADMIN}/status`,
      {
        method: "PATCH",
        token: adminToken,
        body: { isActive: false },
      }
    );
    assert.equal(adminDeactivateSuperAdmin.status, 403);

    // 5. ADMIN & SUPER_ADMIN allowed on executive analytics overview
    const adminOverview = await requestApp("/api/reports/overview", {
      token: adminToken,
    });
    assert.equal(adminOverview.status, 200);

    const superOverview = await requestApp("/api/reports/overview", {
      token: superAdminToken,
    });
    assert.equal(superOverview.status, 200);
  });
});

test("IDOR & tenant/batch scoping blocks cross-student and unassigned-batch access", async () => {
  await withMockedPrisma(async () => {
    const studentAToken = makeTokenFor(IDS.STUDENT_A);
    const trainerAToken = makeTokenFor(IDS.TRAINER_A);

    // Student A cannot read Student B's private user record or profile
    assert.equal(
      (await requestApp(`/api/users/${IDS.STUDENT_B}`, { token: studentAToken }))
        .status,
      403
    );
    assert.equal(
      (
        await requestApp(`/api/users/${IDS.STUDENT_B}/student-profile`, {
          method: "PATCH",
          token: studentAToken,
          body: { bio: "IDOR attempt" },
        })
      ).status,
      403
    );

    // Student A cannot access Student B's enrollment progress or attendance history
    assert.equal(
      (
        await requestApp(`/api/progress/enrollments/${IDS.ENROLLMENT_B}`, {
          token: studentAToken,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await requestApp(`/api/attendance/enrollments/${IDS.ENROLLMENT_B}`, {
          token: studentAToken,
        })
      ).status,
      403
    );

    // Student A cannot record payment on Student B's tuition invoice
    assert.equal(
      (
        await requestApp(`/api/billing/invoices/${IDS.INVOICE_B}/pay`, {
          method: "POST",
          token: studentAToken,
          body: { amount: 100, paymentMethod: "STRIPE" },
        })
      ).status,
      403
    );

    // Trainer A cannot mark attendance, grade submissions, inspect progress, or scan EWS on unassigned batch
    assert.equal(
      (
        await requestApp(
          `/api/attendance/classes/${IDS.CLASS_UNASSIGNED}/mark`,
          {
            method: "POST",
            token: trainerAToken,
            body: {
              records: [{ enrollmentId: IDS.ENROLLMENT_B, status: "PRESENT" }],
            },
          }
        )
      ).status,
      403
    );
    assert.equal(
      (
        await requestApp(`/api/submissions/${IDS.SUBMISSION_UNASSIGNED}/grade`, {
          method: "POST",
          token: trainerAToken,
          body: { score: 95, feedback: "Good work", status: "GRADED" },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await requestApp(`/api/progress/batches/${IDS.BATCH_UNASSIGNED}/students`, {
          token: trainerAToken,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await requestApp("/api/ews/evaluate", {
          method: "POST",
          token: trainerAToken,
          body: { batchId: IDS.BATCH_UNASSIGNED },
        })
      ).status,
      403
    );
    assert.equal(
      (await requestApp(`/api/users/${IDS.STUDENT_B}`, { token: trainerAToken }))
        .status,
      403
    );
  });
});
