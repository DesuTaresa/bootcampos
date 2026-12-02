import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { RoleType } from "@prisma/client";
import { createApp } from "../src/app";
import { ForbiddenError } from "../src/lib/errors";
import {
  assertCanAssignRoles,
  assertProfileOwnershipOrAdmin,
} from "../src/modules/users/users.service";
import {
  createGuestApplicationSchema,
  createUserByAdminSchema,
  listUsersQuerySchema,
  updateMyProfileSchema,
} from "../src/modules/users/users.schema";

async function requestApp(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<{ status: number; body: any }> {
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
          ...(payload ? { "Content-Length": Buffer.byteLength(payload).toString() } : {}),
          ...(options.headers || {}),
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
            // keep raw text
          }
          resolve({ status: res.statusCode ?? 0, body: parsed });
        });
      }
    );

    req.on("error", (err) => {
      server.close();
      reject(err);
    });

    if (payload) {
      req.write(payload);
    }
    req.end();
  });
}

test("Users Zod schemas validate queries, profiles, and guest applications", () => {
  const validQuery = listUsersQuerySchema.safeParse({
    role: "TRAINER",
    isActive: "true",
    page: "2",
    limit: "10",
  });
  assert.equal(validQuery.success, true);
  if (validQuery.success) {
    assert.equal(validQuery.data.isActive, true);
    assert.equal(validQuery.data.page, 2);
  }

  const badAdminUser = createUserByAdminSchema.safeParse({
    name: "New Trainer",
    email: "trainer@bootcampos.dev",
    password: "weak",
    roles: [RoleType.TRAINER],
  });
  assert.equal(badAdminUser.success, false);

  const validProfile = updateMyProfileSchema.safeParse({
    name: "Updated Student",
    studentProfile: {
      githubUrl: "https://github.com/example",
      bio: "Full-stack learner",
    },
  });
  assert.equal(validProfile.success, true);

  const shortMotivation = createGuestApplicationSchema.safeParse({
    fullName: "Visitor One",
    email: "visitor@example.com",
    motivation: "Hi",
  });
  assert.equal(shortMotivation.success, false);
});

test("Privilege escalation guard restricts elevated role assignment to Super Admin", () => {
  // Admin cannot assign ADMIN or SUPER_ADMIN
  assert.throws(
    () => assertCanAssignRoles([RoleType.ADMIN], [RoleType.ADMIN]),
    ForbiddenError
  );
  assert.throws(
    () => assertCanAssignRoles([RoleType.ADMIN], [RoleType.SUPER_ADMIN]),
    ForbiddenError
  );

  // Admin can assign TRAINER / STUDENT
  assert.doesNotThrow(() =>
    assertCanAssignRoles([RoleType.ADMIN], [RoleType.TRAINER])
  );

  // Super Admin can assign ADMIN / SUPER_ADMIN
  assert.doesNotThrow(() =>
    assertCanAssignRoles([RoleType.SUPER_ADMIN], [RoleType.ADMIN])
  );
});

test("Profile ownership guard allows self or Admin and blocks other students", () => {
  const studentActor = {
    id: "student-1",
    email: "s1@bootcampos.dev",
    name: "Student One",
    roles: [RoleType.STUDENT],
  };
  const adminActor = {
    id: "admin-1",
    email: "a1@bootcampos.dev",
    name: "Admin One",
    roles: [RoleType.ADMIN],
  };

  assert.doesNotThrow(() =>
    assertProfileOwnershipOrAdmin(studentActor, "student-1")
  );
  assert.throws(
    () => assertProfileOwnershipOrAdmin(studentActor, "student-2"),
    ForbiddenError
  );
  assert.doesNotThrow(() =>
    assertProfileOwnershipOrAdmin(adminActor, "student-2")
  );
});

test("HTTP user, application, and public routes enforce auth and validation", async () => {
  const usersNoAuth = await requestApp("/api/users");
  assert.equal(usersNoAuth.status, 401);
  assert.equal(usersNoAuth.body.error.code, "UNAUTHORIZED");

  const appsNoAuth = await requestApp("/api/applications");
  assert.equal(appsNoAuth.status, 401);
  assert.equal(appsNoAuth.body.error.code, "UNAUTHORIZED");

  const badPublicApp = await requestApp("/api/public/applications", {
    method: "POST",
    body: {
      fullName: "A",
      email: "invalid-email",
      motivation: "short",
    },
  });
  assert.equal(badPublicApp.status, 400);
  assert.equal(badPublicApp.body.error.code, "VALIDATION_FAILED");
});
