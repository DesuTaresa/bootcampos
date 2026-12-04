import crypto from "crypto";
import PDFDocument from "pdfkit";
import { EnrollmentStatus, InvoiceStatus } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { assertEnrollmentReadAccess } from "../enrollments/enrollments.service";
import { computeEnrollmentProgressData } from "../progress/progress.service";
import { hasAdminAccess } from "../users/users.service";
import { ForbiddenError, NotFoundError, ValidationError } from "../../lib/errors";

export interface CertificateCredentialsPayload {
  studentName: string;
  bootcampTitle: string;
  batchCode: string;
  issuedAt: Date;
}

export function computeCertificateDigest(
  certificateCode: string,
  payload: CertificateCredentialsPayload
): string {
  const year = payload.issuedAt.getUTCFullYear();
  const message = [
    certificateCode.toUpperCase(),
    payload.studentName.trim().toLowerCase(),
    payload.bootcampTitle.trim().toLowerCase(),
    payload.batchCode.trim().toUpperCase(),
    String(year),
  ].join("|");

  return crypto
    .createHmac("sha256", env.certificateSigningKey)
    .update(message)
    .digest("hex");
}

export function generateCertificateCredentials(
  payload: CertificateCredentialsPayload
): {
  certificateCode: string;
  verificationHash: string;
} {
  const year = payload.issuedAt.getUTCFullYear();
  const batchPrefix =
    payload.batchCode.replace(/[^A-Z0-9]/gi, "").toUpperCase().slice(0, 6) ||
    "BC";
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const certificateCode = `BC-${year}-${batchPrefix}-${suffix}`;
  const verificationHash = computeCertificateDigest(certificateCode, payload);

  return { certificateCode, verificationHash };
}

export function verifyCertificateDigest(
  certificateCode: string,
  providedHash: string,
  payload: CertificateCredentialsPayload
): boolean {
  const expected = computeCertificateDigest(certificateCode, payload);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(providedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function checkCertificateEligibility(
  actor: AuthenticatedUser,
  enrollmentId: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      certificate: true,
      invoices: {
        where: { status: { not: InvoiceStatus.CANCELLED } },
      },
    },
  });
  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  await assertEnrollmentReadAccess(actor, enrollment);

  const progress = await computeEnrollmentProgressData(enrollmentId);
  const outstandingBalance = enrollment.invoices.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.amount) - Number(inv.paidAmount)),
    0
  );
  const tuitionSettled = outstandingBalance <= 0;

  const isEligible =
    progress.completion.isEligibleForCompletion && tuitionSettled;

  return {
    enrollmentId,
    isEligible,
    outstandingBalance: Number(outstandingBalance.toFixed(2)),
    tuitionSettled,
    requirements: progress.completion.requirements,
    existingCertificate: enrollment.certificate,
  };
}

export async function issueCertificateForEnrollment(
  actor: AuthenticatedUser,
  enrollmentId: string,
  ipAddress?: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      batch: {
        include: {
          bootcamp: { select: { title: true } },
        },
      },
      certificate: true,
    },
  });

  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  if (!hasAdminAccess(actor.roles) && enrollment.userId !== actor.id) {
    throw new ForbiddenError(
      "You can only claim your own graduation certificate."
    );
  }

  if (enrollment.certificate) {
    return enrollment.certificate;
  }

  const eligibility = await checkCertificateEligibility(actor, enrollmentId);
  if (!eligibility.isEligible) {
    throw new ValidationError(
      "Graduation requirements or tuition balance are not yet satisfied."
    );
  }

  const issuedAt = new Date();
  const { certificateCode, verificationHash } = generateCertificateCredentials({
    studentName: enrollment.user.name,
    bootcampTitle: enrollment.batch.bootcamp.title,
    batchCode: enrollment.batch.code,
    issuedAt,
  });

  const certificate = await prisma.$transaction(async (tx) => {
    const created = await tx.certificate.create({
      data: {
        enrollmentId,
        certificateCode,
        verificationHash,
        issuedAt,
      },
    });

    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        status: EnrollmentStatus.COMPLETED,
        isCompleted: true,
        completedAt: issuedAt,
      },
    });

    await tx.notification.create({
      data: {
        userId: enrollment.userId,
        type: "COURSE_COMPLETED",
        title: "Official Certificate Issued!",
        message: `Congratulations! Your certificate (${certificateCode}) for ${enrollment.batch.bootcamp.title} is ready.`,
        linkUrl: `/verify/${certificateCode}`,
      },
    });

    return created;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "CERTIFICATE_ISSUED",
    entity: "Certificate",
    entityId: certificate.id,
    metadata: { enrollmentId, certificateCode },
    ipAddress,
  });

  return certificate;
}

export async function generateCertificatePdfBuffer(params: {
  studentName: string;
  bootcampTitle: string;
  batchName: string;
  batchCode: string;
  certificateCode: string;
  verificationHash: string;
  issuedAt: Date;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      layout: "landscape",
      size: "A4",
      margin: 50,
    });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc
      .rect(25, 25, doc.page.width - 50, doc.page.height - 50)
      .lineWidth(3)
      .stroke("#1d4ed8");

    doc.moveDown(2);
    doc
      .fontSize(12)
      .fillColor("#1d4ed8")
      .text("BOOTCAMPOS — OFFICIAL GRADUATION CREDENTIAL", {
        align: "center",
      });

    doc.moveDown(1);
    doc
      .fontSize(30)
      .fillColor("#0f172a")
      .text("Certificate of Completion", { align: "center" });

    doc.moveDown(1);
    doc
      .fontSize(13)
      .fillColor("#475569")
      .text("This certifies that", { align: "center" });

    doc.moveDown(0.5);
    doc
      .fontSize(26)
      .fillColor("#0f172a")
      .text(params.studentName, { align: "center" });

    doc.moveDown(0.8);
    doc
      .fontSize(13)
      .fillColor("#475569")
      .text("has successfully completed all academic and project requirements for", {
        align: "center",
      });

    doc.moveDown(0.6);
    doc
      .fontSize(20)
      .fillColor("#1d4ed8")
      .text(params.bootcampTitle, { align: "center" });

    doc.moveDown(0.4);
    doc
      .fontSize(11)
      .fillColor("#64748b")
      .text(`Cohort: ${params.batchName} (${params.batchCode})`, {
        align: "center",
      });

    doc.moveDown(2);
    doc
      .fontSize(10)
      .fillColor("#334155")
      .text(
        `Issued: ${params.issuedAt.toISOString().slice(0, 10)}   |   Verification Code: ${params.certificateCode}`,
        { align: "center" }
      );
    doc
      .fontSize(8)
      .fillColor("#64748b")
      .text(`SHA-256 Digest: ${params.verificationHash}`, { align: "center" });

    doc.end();
  });
}

export async function downloadCertificatePdf(
  actor: AuthenticatedUser,
  enrollmentId: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      user: { select: { name: true } },
      batch: { include: { bootcamp: { select: { title: true } } } },
      certificate: true,
    },
  });

  if (!enrollment || !enrollment.certificate) {
    throw new NotFoundError("Issued certificate not found for this enrollment.");
  }

  await assertEnrollmentReadAccess(actor, enrollment);

  const buffer = await generateCertificatePdfBuffer({
    studentName: enrollment.user.name,
    bootcampTitle: enrollment.batch.bootcamp.title,
    batchName: enrollment.batch.name,
    batchCode: enrollment.batch.code,
    certificateCode: enrollment.certificate.certificateCode,
    verificationHash: enrollment.certificate.verificationHash,
    issuedAt: enrollment.certificate.issuedAt,
  });

  return {
    filename: `${enrollment.certificate.certificateCode}.pdf`,
    buffer,
  };
}

export async function verifyPublicCertificateByCode(code: string) {
  const cert = await prisma.certificate.findUnique({
    where: { certificateCode: code.trim().toUpperCase() },
    include: {
      enrollment: {
        include: {
          user: { select: { name: true } },
          batch: {
            include: {
              bootcamp: { select: { title: true, durationWeeks: true } },
            },
          },
          gamification: {
            include: {
              userBadges: {
                include: {
                  badge: {
                    select: {
                      code: true,
                      name: true,
                      description: true,
                      iconUrl: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!cert) {
    throw new NotFoundError("Certificate verification code not found.");
  }

  const isDigestValid = verifyCertificateDigest(
    cert.certificateCode,
    cert.verificationHash,
    {
      studentName: cert.enrollment.user.name,
      bootcampTitle: cert.enrollment.batch.bootcamp.title,
      batchCode: cert.enrollment.batch.code,
      issuedAt: cert.issuedAt,
    }
  );

  return {
    isValid: isDigestValid,
    certificateCode: cert.certificateCode,
    verificationHash: cert.verificationHash,
    issuedAt: cert.issuedAt,
    studentName: cert.enrollment.user.name,
    bootcampTitle: cert.enrollment.batch.bootcamp.title,
    durationWeeks: cert.enrollment.batch.bootcamp.durationWeeks,
    batchName: cert.enrollment.batch.name,
    batchCode: cert.enrollment.batch.code,
    earnedBadges:
      cert.enrollment.gamification?.userBadges.map((ub) => ub.badge) ?? [],
  };
}
