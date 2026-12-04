import crypto from "crypto";
import PDFDocument from "pdfkit";
import { InvoiceStatus, Prisma, RoleType } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { recordAuditLog } from "../../lib/audit";
import { AuthenticatedUser } from "../../middleware/auth.middleware";
import { hasAdminAccess } from "../users/users.service";
import { ForbiddenError, NotFoundError, ValidationError } from "../../lib/errors";
import {
  CreateInvoiceInput,
  ListInvoicesQuery,
  RecordPaymentInput,
} from "./extras.schema";

export function computeInvoiceStatus(
  totalAmount: number,
  paidAmount: number
): InvoiceStatus {
  if (paidAmount >= totalAmount) return InvoiceStatus.PAID;
  if (paidAmount > 0) return InvoiceStatus.PARTIALLY_PAID;
  return InvoiceStatus.UNPAID;
}

export function assertValidPaymentAmount(
  paymentAmount: number,
  remainingBalance: number
): void {
  if (remainingBalance <= 0) {
    throw new ValidationError("Invoice has no remaining balance to pay.");
  }
  if (paymentAmount <= 0) {
    throw new ValidationError("Payment amount must be greater than zero.");
  }
  // Allow tiny floating point epsilon (0.01)
  if (paymentAmount > remainingBalance + 0.001) {
    throw new ValidationError(
      `Payment amount (${paymentAmount}) exceeds remaining balance (${remainingBalance.toFixed(2)}).`
    );
  }
}

export async function listInvoices(
  actor: AuthenticatedUser,
  query: ListInvoicesQuery
) {
  const isAdmin = hasAdminAccess(actor.roles);
  const isStudent = actor.roles.includes(RoleType.STUDENT);

  if (!isAdmin && !isStudent) {
    throw new ForbiddenError("Financial records are restricted to students and administrators.");
  }

  const where: Prisma.InvoiceWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.enrollmentId ? { enrollmentId: query.enrollmentId } : {}),
    enrollment: {
      ...(isAdmin ? {} : { userId: actor.id }),
      ...(query.batchId ? { batchId: query.batchId } : {}),
    },
  };

  const [total, items] = await prisma.$transaction([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      orderBy: { createdAt: "desc" },
      include: {
        enrollment: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            batch: {
              include: { bootcamp: { select: { id: true, title: true } } },
            },
          },
        },
        payments: { orderBy: { paidAt: "desc" } },
      },
    }),
  ]);

  const totalInvoiced = items.reduce((sum, inv) => sum + Number(inv.amount), 0);
  const totalCollected = items.reduce((sum, inv) => sum + Number(inv.paidAmount), 0);

  return {
    items,
    summary: {
      totalInvoiced: Number(totalInvoiced.toFixed(2)),
      totalCollected: Number(totalCollected.toFixed(2)),
      totalOutstanding: Number(Math.max(0, totalInvoiced - totalCollected).toFixed(2)),
    },
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit) || 1,
    },
  };
}

export async function createInvoice(
  actor: AuthenticatedUser,
  input: CreateInvoiceInput,
  ipAddress?: string
) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id: input.enrollmentId },
    include: {
      batch: { include: { bootcamp: { select: { title: true } } } },
    },
  });
  if (!enrollment) {
    throw new NotFoundError("Enrollment not found");
  }

  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  const invoiceNumber = `INV-${year}-${suffix}`;

  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: {
        enrollmentId: input.enrollmentId,
        invoiceNumber,
        amount: input.amount,
        paidAmount: 0,
        dueDate: input.dueDate,
        status: InvoiceStatus.UNPAID,
      },
    });

    await tx.notification.create({
      data: {
        userId: enrollment.userId,
        type: "INVOICE_ISSUED",
        title: "New Tuition Invoice Issued",
        message: `Invoice ${invoiceNumber} for $${input.amount.toFixed(2)} (${enrollment.batch.bootcamp.title}) is due on ${input.dueDate.toISOString().slice(0, 10)}.`,
        linkUrl: "/student/invoices",
      },
    });

    return created;
  });

  await recordAuditLog({
    userId: actor.id,
    action: "INVOICE_CREATED",
    entity: "Invoice",
    entityId: invoice.id,
    metadata: { invoiceNumber, amount: input.amount },
    ipAddress,
  });

  return invoice;
}

export async function recordInvoicePayment(
  actor: AuthenticatedUser,
  invoiceId: string,
  input: RecordPaymentInput,
  ipAddress?: string
) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      enrollment: { select: { userId: true } },
    },
  });

  if (!invoice) {
    throw new NotFoundError("Invoice not found");
  }

  if (!hasAdminAccess(actor.roles) && invoice.enrollment.userId !== actor.id) {
    throw new ForbiddenError("You can only pay your own tuition invoices.");
  }

  if (invoice.status === InvoiceStatus.CANCELLED) {
    throw new ValidationError("Cannot record payment on a cancelled invoice.");
  }

  const totalAmount = Number(invoice.amount);
  const currentPaid = Number(invoice.paidAmount);
  const remaining = Math.max(0, totalAmount - currentPaid);

  assertValidPaymentAmount(input.amount, remaining);

  const newPaidAmount = Number((currentPaid + input.amount).toFixed(2));
  const nextStatus = computeInvoiceStatus(totalAmount, newPaidAmount);

  const receiptNumber = `RCPT-${new Date().getUTCFullYear()}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        invoiceId,
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        transactionRef:
          input.transactionRef || `SIM-${Date.now()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
        receiptNumber,
      },
    });

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoiceId },
      data: {
        paidAmount: newPaidAmount,
        status: nextStatus,
      },
    });

    await tx.notification.create({
      data: {
        userId: invoice.enrollment.userId,
        type: "PAYMENT_RECEIVED",
        title: "Payment Receipt Confirmed",
        message: `Payment of $${input.amount.toFixed(2)} received for ${invoice.invoiceNumber} (Receipt: ${receiptNumber}).`,
        linkUrl: "/student/invoices",
      },
    });

    return { payment, invoice: updatedInvoice };
  });

  await recordAuditLog({
    userId: actor.id,
    action: "PAYMENT_RECORDED",
    entity: "Payment",
    entityId: result.payment.id,
    metadata: {
      invoiceId,
      amount: input.amount,
      method: input.paymentMethod,
      receiptNumber,
    },
    ipAddress,
  });

  return result;
}

export async function generateReceiptPdfBuffer(params: {
  receiptNumber: string;
  invoiceNumber: string;
  studentName: string;
  studentEmail: string;
  bootcampTitle: string;
  amountPaid: number;
  paymentMethod: string;
  transactionRef: string | null;
  paidAt: Date;
  remainingBalance: number;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(18).text("BootcampOS — Official Tuition Receipt", {
      underline: true,
    });
    doc.moveDown(1);

    doc.fontSize(11).text(
      [
        `Receipt Number: ${params.receiptNumber}`,
        `Invoice Number: ${params.invoiceNumber}`,
        `Student: ${params.studentName} (${params.studentEmail})`,
        `Program: ${params.bootcampTitle}`,
        `Date Paid: ${params.paidAt.toISOString()}`,
        `Payment Method: ${params.paymentMethod}`,
        `Transaction Ref: ${params.transactionRef ?? "N/A"}`,
        `Amount Paid: $${params.amountPaid.toFixed(2)}`,
        `Remaining Invoice Balance: $${params.remainingBalance.toFixed(2)}`,
      ].join("\n\n")
    );

    doc.end();
  });
}

export async function getPaymentReceipt(
  actor: AuthenticatedUser,
  paymentId: string
) {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      invoice: {
        include: {
          enrollment: {
            include: {
              user: { select: { id: true, name: true, email: true } },
              batch: {
                include: { bootcamp: { select: { title: true } } },
              },
            },
          },
        },
      },
    },
  });

  if (!payment) {
    throw new NotFoundError("Payment receipt not found");
  }

  if (
    !hasAdminAccess(actor.roles) &&
    payment.invoice.enrollment.userId !== actor.id
  ) {
    throw new ForbiddenError("You can only view your own payment receipts.");
  }

  const remainingBalance = Math.max(
    0,
    Number(payment.invoice.amount) - Number(payment.invoice.paidAmount)
  );

  return {
    receiptNumber: payment.receiptNumber,
    invoiceNumber: payment.invoice.invoiceNumber,
    studentName: payment.invoice.enrollment.user.name,
    studentEmail: payment.invoice.enrollment.user.email,
    bootcampTitle: payment.invoice.enrollment.batch.bootcamp.title,
    amountPaid: Number(payment.amount),
    paymentMethod: payment.paymentMethod,
    transactionRef: payment.transactionRef,
    paidAt: payment.paidAt,
    remainingBalance: Number(remainingBalance.toFixed(2)),
  };
}
