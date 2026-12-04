import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { InvoiceStatus } from "@prisma/client";
import { createApp } from "../src/app";
import { ValidationError } from "../src/lib/errors";
import { determineEligibleBadgeCodes } from "../src/modules/extras/gamification.service";
import {
  generateCertificateCredentials,
  generateCertificatePdfBuffer,
  verifyCertificateDigest,
} from "../src/modules/extras/certificates.service";
import {
  assertValidPaymentAmount,
  computeInvoiceStatus,
  generateReceiptPdfBuffer,
} from "../src/modules/extras/billing.service";
import {
  createInvoiceSchema,
  recordPaymentSchema,
} from "../src/modules/extras/extras.schema";

async function requestApp(
  path: string,
  options: {
    method?: string;
    body?: unknown;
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

test("determineEligibleBadgeCodes evaluates XP, attendance, and milestone rules", () => {
  const starter = determineEligibleBadgeCodes({
    currentXP: 10,
    presentCount: 1,
    absentCount: 0,
    approvedMilestonesCount: 0,
  });
  assert.deepEqual(starter, ["FIRST_STEP"]);

  const allBadges = determineEligibleBadgeCodes({
    currentXP: 200,
    presentCount: 5,
    absentCount: 0,
    approvedMilestonesCount: 1,
  });
  assert.deepEqual(
    allBadges.sort(),
    ["CODE_WARRIOR", "FIRST_STEP", "MASTER_DEVELOPER", "PERFECT_ATTENDANCE"].sort()
  );
});

test("Cryptographic certificate signing, verification, and PDF export work accurately", async () => {
  const payload = {
    studentName: "Michael Chang",
    bootcampTitle: "Full-Stack Web Development",
    batchCode: "FSW-2026-A",
    issuedAt: new Date("2026-12-04T00:00:00Z"),
  };

  const creds = generateCertificateCredentials(payload);
  assert.match(creds.certificateCode, /^BC-2026-FSW202-[0-9A-F]{6}$/);
  assert.equal(creds.verificationHash.length, 64);

  assert.equal(
    verifyCertificateDigest(creds.certificateCode, creds.verificationHash, payload),
    true
  );

  // Tampered student name must fail verification
  assert.equal(
    verifyCertificateDigest(creds.certificateCode, creds.verificationHash, {
      ...payload,
      studentName: "Impostor Name",
    }),
    false
  );

  const certPdf = await generateCertificatePdfBuffer({
    ...payload,
    batchName: "Full-Stack Cohort 2026-A",
    certificateCode: creds.certificateCode,
    verificationHash: creds.verificationHash,
  });
  assert.ok(Buffer.isBuffer(certPdf));
  assert.equal(certPdf.subarray(0, 5).toString("utf8"), "%PDF-");
});

test("Tuition invoice status, payment validation, and PDF receipt generation work accurately", async () => {
  assert.equal(computeInvoiceStatus(2400, 0), InvoiceStatus.UNPAID);
  assert.equal(computeInvoiceStatus(2400, 1200), InvoiceStatus.PARTIALLY_PAID);
  assert.equal(computeInvoiceStatus(2400, 2400), InvoiceStatus.PAID);

  assert.doesNotThrow(() => assertValidPaymentAmount(500, 1200));
  assert.throws(() => assertValidPaymentAmount(0, 1200), ValidationError);
  assert.throws(() => assertValidPaymentAmount(1500, 1200), ValidationError);
  assert.throws(() => assertValidPaymentAmount(100, 0), ValidationError);

  assert.equal(
    createInvoiceSchema.safeParse({
      enrollmentId: "550e8400-e29b-41d4-a716-446655440000",
      amount: 2400,
      dueDate: "2026-12-31",
    }).success,
    true
  );
  assert.equal(
    recordPaymentSchema.safeParse({
      amount: -50,
    }).success,
    false
  );

  const receiptPdf = await generateReceiptPdfBuffer({
    receiptNumber: "RCPT-2026-ABC123",
    invoiceNumber: "INV-2026-XYZ789",
    studentName: "Emily Watson",
    studentEmail: "emily@bootcampos.dev",
    bootcampTitle: "Full-Stack Web Development",
    amountPaid: 1200,
    paymentMethod: "STRIPE",
    transactionRef: "SIM-12345",
    paidAt: new Date("2026-12-04T00:00:00Z"),
    remainingBalance: 1200,
  });
  assert.ok(Buffer.isBuffer(receiptPdf));
  assert.equal(receiptPdf.subarray(0, 5).toString("utf8"), "%PDF-");
});

test("HTTP gamification, certificates, and billing routes enforce authentication", async () => {
  const leaderboard = await requestApp(
    "/api/gamification/batches/550e8400-e29b-41d4-a716-446655440000/leaderboard"
  );
  assert.equal(leaderboard.status, 401);

  const eligibility = await requestApp(
    "/api/certificates/enrollments/550e8400-e29b-41d4-a716-446655440000/eligibility"
  );
  assert.equal(eligibility.status, 401);

  const invoices = await requestApp("/api/billing/invoices");
  assert.equal(invoices.status, 401);
});
