import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { RoleType } from "@prisma/client";
import { createApp } from "../src/app";
import { signAccessToken, verifyAccessToken } from "../src/lib/jwt";
import { requireRole } from "../src/middleware/auth.middleware";
import { ForbiddenError, UnauthorizedError } from "../src/lib/errors";
import { loginSchema, registerSchema } from "../src/modules/auth/auth.schema";

async function requestApp(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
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
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: parsed });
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

test("JWT signing and verification round-trip", () => {
  const token = signAccessToken({
    id: "user-123",
    email: "student@bootcampos.dev",
    name: "Sample Student",
    roles: [RoleType.STUDENT],
  });

  const decoded = verifyAccessToken(token);
  assert.ok(decoded);
  assert.equal(decoded.sub, "user-123");
  assert.equal(decoded.email, "student@bootcampos.dev");
  assert.deepEqual(decoded.roles, [RoleType.STUDENT]);

  assert.equal(verifyAccessToken(`${token}tampered`), null);
});

test("Auth Zod schemas enforce password policy and email format", () => {
  const weak = registerSchema.safeParse({
    name: "Test User",
    email: "test@example.com",
    password: "weak",
  });
  assert.equal(weak.success, false);

  const valid = registerSchema.safeParse({
    name: "Test User",
    email: "TEST@Example.com",
    password: "Password1",
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.email, "test@example.com");
  }

  const invalidLogin = loginSchema.safeParse({
    email: "not-an-email",
    password: "",
  });
  assert.equal(invalidLogin.success, false);
});

test("RBAC requireRole middleware enforces role hierarchy", () => {
  const adminOnly = requireRole(RoleType.ADMIN);

  // Unauthenticated -> UnauthorizedError
  let capturedErr: unknown;
  adminOnly({} as any, {} as any, (err) => {
    capturedErr = err;
  });
  assert.ok(capturedErr instanceof UnauthorizedError);

  // Student accessing admin route -> ForbiddenError
  capturedErr = undefined;
  adminOnly(
    { user: { id: "1", email: "s@b.dev", name: "S", roles: [RoleType.STUDENT] } } as any,
    {} as any,
    (err) => {
      capturedErr = err;
    }
  );
  assert.ok(capturedErr instanceof ForbiddenError);

  // Super Admin accessing admin route -> allowed
  capturedErr = undefined;
  adminOnly(
    { user: { id: "2", email: "sa@b.dev", name: "SA", roles: [RoleType.SUPER_ADMIN] } } as any,
    {} as any,
    (err) => {
      capturedErr = err;
    }
  );
  assert.equal(capturedErr, undefined);
});

test("HTTP validation and auth guards reject invalid/unauthenticated requests", async () => {
  const health = await requestApp("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.body.success, true);

  const badRegister = await requestApp("/api/auth/register", {
    method: "POST",
    body: { name: "A", email: "bad", password: "123" },
  });
  assert.equal(badRegister.status, 400);
  assert.equal(badRegister.body.success, false);
  assert.equal(badRegister.body.error.code, "VALIDATION_FAILED");
  assert.ok(Array.isArray(badRegister.body.error.details));

  const meNoAuth = await requestApp("/api/auth/me");
  assert.equal(meNoAuth.status, 401);
  assert.equal(meNoAuth.body.error.code, "UNAUTHORIZED");

  const meBadToken = await requestApp("/api/auth/me", {
    headers: { Authorization: "Bearer invalid.jwt.token" },
  });
  assert.equal(meBadToken.status, 401);
  assert.equal(meBadToken.body.error.code, "UNAUTHORIZED");

  const logout = await requestApp("/api/auth/logout", { method: "POST" });
  assert.equal(logout.status, 200);
  assert.equal(logout.body.success, true);

  const notFound = await requestApp("/api/does-not-exist");
  assert.equal(notFound.status, 404);
  assert.equal(notFound.body.error.code, "NOT_FOUND");
});
