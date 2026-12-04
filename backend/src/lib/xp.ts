import { Prisma } from "@prisma/client";

export async function awardEnrollmentXpOnce(
  tx: Prisma.TransactionClient,
  params: {
    enrollmentId: string;
    amount: number;
    reasonKey: string;
    description?: string;
  }
): Promise<number> {
  const profile = await tx.gamificationProfile.upsert({
    where: { enrollmentId: params.enrollmentId },
    update: {},
    create: {
      enrollmentId: params.enrollmentId,
      currentXP: 0,
      currentStreakDays: 1,
    },
  });

  const existing = await tx.xpTransaction.findFirst({
    where: {
      profileId: profile.id,
      reason: { startsWith: params.reasonKey },
    },
  });

  if (existing) return 0;

  await tx.gamificationProfile.update({
    where: { id: profile.id },
    data: {
      currentXP: { increment: params.amount },
      lastActiveDate: new Date(),
    },
  });

  const label = params.description
    ? `${params.reasonKey} (${params.description})`
    : params.reasonKey;

  await tx.xpTransaction.create({
    data: {
      profileId: profile.id,
      amount: params.amount,
      reason: label.slice(0, 200),
    },
  });

  return params.amount;
}
