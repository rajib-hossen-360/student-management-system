import { prisma } from "../../config/prisma.js";
import {
  EnrollmentStatus,
  FeeLedgerDirection,
  FeePaymentEntryType,
  FeeStatus,
  PaymentMethod,
  StudentStatus,
  type Prisma,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { generateNextReceiptNumber } from "../../utils/codes.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import { getAllowedStudentIdsForRole } from "../../utils/tenantScope.js";

function computeFeeStatus(
  amountDue: number,
  discountAmount: number,
  amountPaid: number
): FeeStatus {
  const netDue = Math.max(0, amountDue - discountAmount);
  if (amountPaid >= netDue) return FeeStatus.PAID;
  if (amountPaid > 0) return FeeStatus.PARTIAL;
  return FeeStatus.UNPAID;
}

async function recalculateFeeRecord(
  tx: Prisma.TransactionClient,
  tenantId: string,
  feeRecordId: string
) {
  const [record, ledger] = await Promise.all([
    tx.feeRecord.findFirst({
      where: { id: feeRecordId, tenantId },
    }),
    tx.feePayment.findMany({
      where: { tenantId, feeRecordId },
      select: { direction: true, amount: true },
    }),
  ]);

  if (!record) {
    throw new AppError(404, "FEE_RECORD_NOT_FOUND", "Fee record not found");
  }

  let netPaid = 0;
  for (const entry of ledger) {
    const amt = Number(entry.amount);
    netPaid += entry.direction === FeeLedgerDirection.CREDIT ? amt : -amt;
  }
  netPaid = Math.max(0, Number(netPaid.toFixed(2)));

  const status = computeFeeStatus(
    Number(record.amountDue),
    Number(record.discountAmount),
    netPaid
  );

  return tx.feeRecord.update({
    where: { id: record.id },
    data: { amountPaid: netPaid, status },
  });
}

export async function listFeeRecords(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    billingMonth?: number;
    billingYear?: number;
    status?: FeeStatus;
    courseId?: string;
    studentId?: string;
    search?: string;
  }
) {
  const allowedStudentIds = await getAllowedStudentIdsForRole(auth);
  if (
    filters.studentId &&
    allowedStudentIds !== null &&
    !allowedStudentIds.includes(filters.studentId)
  ) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this student's fees");
  }

  const where: Prisma.FeeRecordWhereInput = {
    tenantId: auth.tenantId,
    ...(filters.billingMonth ? { billingMonth: filters.billingMonth } : {}),
    ...(filters.billingYear ? { billingYear: filters.billingYear } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.courseId ? { courseId: filters.courseId } : {}),
    ...(filters.studentId
      ? { studentId: filters.studentId }
      : allowedStudentIds !== null
        ? { studentId: { in: allowedStudentIds } }
        : {}),
    ...(filters.search
      ? {
          student: {
            OR: [
              { fullName: { contains: filters.search, mode: "insensitive" } },
              { studentCode: { contains: filters.search, mode: "insensitive" } },
              { phone: { contains: filters.search, mode: "insensitive" } },
            ],
          },
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [total, items] = await Promise.all([
    prisma.feeRecord.count({ where }),
    prisma.feeRecord.findMany({
      where,
      orderBy: [
        { billingYear: "desc" },
        { billingMonth: "desc" },
        { student: { studentCode: "asc" } },
      ],
      skip,
      take: filters.limit,
      include: {
        student: {
          select: { id: true, studentCode: true, fullName: true, phone: true },
        },
        course: { select: { id: true, code: true, name: true } },
        feePayments: {
          orderBy: { paidAt: "desc" },
          select: {
            id: true,
            receiptNumber: true,
            entryType: true,
            direction: true,
            amount: true,
            paymentMethod: true,
            paidAt: true,
          },
        },
      },
    }),
  ]);

  return {
    items: items.map((r) => {
      const amountDue = Number(r.amountDue);
      const discountAmount = Number(r.discountAmount);
      const amountPaid = Number(r.amountPaid);
      const netDue = Math.max(0, amountDue - discountAmount);
      return {
        ...r,
        amountDue,
        discountAmount,
        amountPaid,
        netDue,
        remainingDue: Math.max(0, Number((netDue - amountPaid).toFixed(2))),
        feePayments: r.feePayments.map((p) => ({
          ...p,
          amount: Number(p.amount),
        })),
      };
    }),
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

async function getTenantFeeSettings(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<{ defaultFeeDueDay: number; receiptPrefix: string }> {
  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { websiteConfig: true },
  });
  const cfg =
    tenant?.websiteConfig && typeof tenant.websiteConfig === "object"
      ? (tenant.websiteConfig as Record<string, unknown>)
      : {};
  const rawDay = Number(cfg.defaultFeeDueDay);
  const defaultFeeDueDay =
    Number.isInteger(rawDay) && rawDay >= 1 && rawDay <= 28 ? rawDay : 10;
  const receiptPrefix =
    typeof cfg.receiptPrefix === "string" ? cfg.receiptPrefix : "RCP";
  return { defaultFeeDueDay, receiptPrefix };
}

export async function generateMonthlyFees(
  auth: TenantAuthContext,
  input: {
    billingMonth: number;
    billingYear: number;
    dueDay?: number;
    courseId?: string;
    studentId?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    const settings = await getTenantFeeSettings(tx, auth.tenantId);
    const effectiveDueDay = input.dueDay ?? settings.defaultFeeDueDay;
    const dueDate = new Date(
      Date.UTC(input.billingYear, input.billingMonth - 1, effectiveDueDay)
    );
    const enrollments = await tx.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        status: EnrollmentStatus.ACTIVE,
        student: {
          deletedAt: null,
          status: StudentStatus.ACTIVE,
          ...(input.studentId ? { id: input.studentId } : {}),
        },
        batch: {
          deletedAt: null,
          ...(input.courseId ? { courseId: input.courseId } : {}),
        },
      },
      include: {
        batch: {
          include: {
            course: { select: { id: true, monthlyFee: true, isActive: true } },
          },
        },
      },
    });

    const uniquePairs = new Map<
      string,
      { studentId: string; courseId: string; monthlyFee: number }
    >();
    for (const enr of enrollments) {
      if (!enr.batch.course.isActive) continue;
      const key = `${enr.studentId}:${enr.batch.courseId}`;
      if (!uniquePairs.has(key)) {
        uniquePairs.set(key, {
          studentId: enr.studentId,
          courseId: enr.batch.courseId,
          monthlyFee: Number(enr.batch.course.monthlyFee),
        });
      }
    }

    const existing = await tx.feeRecord.findMany({
      where: {
        tenantId: auth.tenantId,
        billingMonth: input.billingMonth,
        billingYear: input.billingYear,
      },
      select: { studentId: true, courseId: true },
    });
    const existingKeys = new Set(
      existing.map((e) => `${e.studentId}:${e.courseId}`)
    );

    const toCreate = Array.from(uniquePairs.entries())
      .filter(([key]) => !existingKeys.has(key))
      .map(([, val]) => ({
        tenantId: auth.tenantId,
        studentId: val.studentId,
        courseId: val.courseId,
        billingMonth: input.billingMonth,
        billingYear: input.billingYear,
        amountDue: val.monthlyFee,
        discountAmount: 0,
        amountPaid: 0,
        dueDate,
        status: val.monthlyFee === 0 ? FeeStatus.PAID : FeeStatus.UNPAID,
      }));

    if (toCreate.length > 0) {
      await tx.feeRecord.createMany({ data: toCreate });
    }

    const skippedCount = uniquePairs.size - toCreate.length;

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "FEES_GENERATED",
        entityType: "FeeRecord",
        entityId: `${input.billingYear}-${input.billingMonth}`,
        details: {
          billingMonth: input.billingMonth,
          billingYear: input.billingYear,
          createdCount: toCreate.length,
          skippedCount,
        },
      },
      tx
    );

    return {
      billingMonth: input.billingMonth,
      billingYear: input.billingYear,
      createdCount: toCreate.length,
      skippedCount,
    };
  });
}

export async function updateFeeDiscount(
  auth: TenantAuthContext,
  feeRecordId: string,
  data: { discountAmount: number; notes?: string | null }
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.feeRecord.findFirst({
      where: { id: feeRecordId, tenantId: auth.tenantId },
    });
    if (!existing) {
      throw new AppError(404, "FEE_RECORD_NOT_FOUND", "Fee record not found");
    }

    const amountDue = Number(existing.amountDue);
    const amountPaid = Number(existing.amountPaid);

    if (data.discountAmount > amountDue) {
      throw new AppError(
        400,
        "DISCOUNT_EXCEEDS_FEE",
        "Discount cannot exceed total course monthly fee"
      );
    }

    const nextNetDue = amountDue - data.discountAmount;
    if (nextNetDue < amountPaid) {
      throw new AppError(
        400,
        "DISCOUNT_BELOW_PAID",
        "Net due after discount cannot be less than already paid amount"
      );
    }

    const nextStatus = computeFeeStatus(amountDue, data.discountAmount, amountPaid);
    const updated = await tx.feeRecord.update({
      where: { id: existing.id },
      data: {
        discountAmount: data.discountAmount,
        status: nextStatus,
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "FEE_DISCOUNT_UPDATED",
        entityType: "FeeRecord",
        entityId: existing.id,
        details: { discountAmount: data.discountAmount, status: nextStatus },
      },
      tx
    );

    return {
      ...updated,
      amountDue: Number(updated.amountDue),
      discountAmount: Number(updated.discountAmount),
      amountPaid: Number(updated.amountPaid),
    };
  });
}

export async function recordFeePayment(
  auth: TenantAuthContext,
  feeRecordId: string,
  input: {
    amount: number;
    paymentMethod: PaymentMethod;
    transactionRef?: string | null;
    paidAt?: string;
    notes?: string | null;
    idempotencyKey?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const dup = await tx.feePayment.findUnique({
        where: {
          tenantId_idempotencyKey: {
            tenantId: auth.tenantId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (dup) {
        throw new AppError(
          409,
          "DUPLICATE_PAYMENT",
          "Duplicate payment submission detected for this idempotency key"
        );
      }
    }

    const feeRecord = await tx.feeRecord.findFirst({
      where: { id: feeRecordId, tenantId: auth.tenantId },
    });
    if (!feeRecord) {
      throw new AppError(404, "FEE_RECORD_NOT_FOUND", "Fee record not found");
    }

    const netDue = Math.max(
      0,
      Number(feeRecord.amountDue) - Number(feeRecord.discountAmount)
    );
    const alreadyPaid = Number(feeRecord.amountPaid);
    const remainingDue = Number((netDue - alreadyPaid).toFixed(2));

    if (remainingDue <= 0) {
      throw new AppError(
        400,
        "FEE_ALREADY_PAID",
        "This fee record has already been paid in full"
      );
    }

    if (input.amount > remainingDue) {
      throw new AppError(
        400,
        "OVERPAYMENT_NOT_ALLOWED",
        `Payment amount (${input.amount}) exceeds remaining balance (${remainingDue})`
      );
    }

    const settings = await getTenantFeeSettings(tx, auth.tenantId);
    const receiptNumber = await generateNextReceiptNumber(
      tx,
      auth.tenantId,
      settings.receiptPrefix
    );
    const paidAt = input.paidAt
      ? new Date(`${input.paidAt}T12:00:00.000Z`)
      : new Date();

    const payment = await tx.feePayment.create({
      data: {
        tenantId: auth.tenantId,
        feeRecordId: feeRecord.id,
        studentId: feeRecord.studentId,
        receiptNumber,
        entryType: FeePaymentEntryType.PAYMENT,
        direction: FeeLedgerDirection.CREDIT,
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        transactionRef: input.transactionRef ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
        paidAt,
        recordedById: auth.userId,
        notes: input.notes ?? null,
      },
    });

    const updatedRecord = await recalculateFeeRecord(
      tx,
      auth.tenantId,
      feeRecord.id
    );

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "FEE_PAYMENT_RECORDED",
        entityType: "FeePayment",
        entityId: payment.id,
        details: {
          receiptNumber: payment.receiptNumber,
          amount: Number(payment.amount),
          paymentMethod: payment.paymentMethod,
          feeRecordId: feeRecord.id,
        },
      },
      tx
    );

    return {
      payment: { ...payment, amount: Number(payment.amount) },
      feeRecord: {
        ...updatedRecord,
        amountDue: Number(updatedRecord.amountDue),
        discountAmount: Number(updatedRecord.discountAmount),
        amountPaid: Number(updatedRecord.amountPaid),
      },
    };
  });
}

export async function reverseFeePayment(
  auth: TenantAuthContext,
  paymentId: string,
  input: { amount?: number; reason: string; idempotencyKey?: string }
) {
  return prisma.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const dup = await tx.feePayment.findUnique({
        where: {
          tenantId_idempotencyKey: {
            tenantId: auth.tenantId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (dup) {
        throw new AppError(
          409,
          "DUPLICATE_REVERSAL",
          "Duplicate reversal submission detected"
        );
      }
    }

    const original = await tx.feePayment.findFirst({
      where: { id: paymentId, tenantId: auth.tenantId },
      include: {
        reversals: { select: { amount: true } },
      },
    });

    if (!original) {
      throw new AppError(404, "PAYMENT_NOT_FOUND", "Payment record not found");
    }

    if (original.entryType !== FeePaymentEntryType.PAYMENT) {
      throw new AppError(
        400,
        "INVALID_REVERSAL_TARGET",
        "Only PAYMENT entries can be reversed"
      );
    }

    const alreadyReversed = original.reversals.reduce(
      (sum, r) => sum + Number(r.amount),
      0
    );
    const originalAmt = Number(original.amount);
    const maxReversible = Number((originalAmt - alreadyReversed).toFixed(2));

    if (maxReversible <= 0) {
      throw new AppError(
        400,
        "ALREADY_FULLY_REVERSED",
        "This payment has already been fully reversed"
      );
    }

    const reversalAmt = input.amount ?? maxReversible;
    if (reversalAmt > maxReversible) {
      throw new AppError(
        400,
        "REVERSAL_EXCEEDS_ORIGINAL",
        `Reversal amount (${reversalAmt}) exceeds remaining reversible balance (${maxReversible})`
      );
    }

    const settings = await getTenantFeeSettings(tx, auth.tenantId);
    const receiptNumber = await generateNextReceiptNumber(
      tx,
      auth.tenantId,
      settings.receiptPrefix
    );

    const reversal = await tx.feePayment.create({
      data: {
        tenantId: auth.tenantId,
        feeRecordId: original.feeRecordId,
        studentId: original.studentId,
        receiptNumber,
        entryType: FeePaymentEntryType.REVERSAL,
        direction: FeeLedgerDirection.DEBIT,
        amount: reversalAmt,
        paymentMethod: original.paymentMethod,
        reversedPaymentId: original.id,
        idempotencyKey: input.idempotencyKey ?? null,
        recordedById: auth.userId,
        notes: input.reason,
      },
    });

    const updatedRecord = await recalculateFeeRecord(
      tx,
      auth.tenantId,
      original.feeRecordId
    );

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "FEE_PAYMENT_REVERSED",
        entityType: "FeePayment",
        entityId: reversal.id,
        details: {
          reversedPaymentId: original.id,
          receiptNumber: reversal.receiptNumber,
          amount: reversalAmt,
          reason: input.reason,
        },
      },
      tx
    );

    return {
      reversal: { ...reversal, amount: Number(reversal.amount) },
      feeRecord: {
        ...updatedRecord,
        amountDue: Number(updatedRecord.amountDue),
        discountAmount: Number(updatedRecord.discountAmount),
        amountPaid: Number(updatedRecord.amountPaid),
      },
    };
  });
}

export async function createFeeAdjustment(
  auth: TenantAuthContext,
  feeRecordId: string,
  input: {
    amount: number;
    direction: FeeLedgerDirection;
    paymentMethod: PaymentMethod;
    reason: string;
    idempotencyKey?: string;
  }
) {
  return prisma.$transaction(async (tx) => {
    if (input.idempotencyKey) {
      const dup = await tx.feePayment.findUnique({
        where: {
          tenantId_idempotencyKey: {
            tenantId: auth.tenantId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (dup) {
        throw new AppError(409, "DUPLICATE_ADJUSTMENT", "Duplicate adjustment detected");
      }
    }

    const feeRecord = await tx.feeRecord.findFirst({
      where: { id: feeRecordId, tenantId: auth.tenantId },
    });
    if (!feeRecord) {
      throw new AppError(404, "FEE_RECORD_NOT_FOUND", "Fee record not found");
    }

    const netDue = Math.max(
      0,
      Number(feeRecord.amountDue) - Number(feeRecord.discountAmount)
    );
    const currentPaid = Number(feeRecord.amountPaid);

    if (input.direction === FeeLedgerDirection.CREDIT) {
      const remaining = Number((netDue - currentPaid).toFixed(2));
      if (input.amount > remaining) {
        throw new AppError(
          400,
          "ADJUSTMENT_EXCEEDS_DUE",
          `Credit adjustment (${input.amount}) exceeds remaining balance (${remaining})`
        );
      }
    } else {
      if (input.amount > currentPaid) {
        throw new AppError(
          400,
          "ADJUSTMENT_EXCEEDS_PAID",
          `Debit adjustment (${input.amount}) exceeds currently paid balance (${currentPaid})`
        );
      }
    }

    const settings = await getTenantFeeSettings(tx, auth.tenantId);
    const receiptNumber = await generateNextReceiptNumber(
      tx,
      auth.tenantId,
      settings.receiptPrefix
    );

    const adjustment = await tx.feePayment.create({
      data: {
        tenantId: auth.tenantId,
        feeRecordId: feeRecord.id,
        studentId: feeRecord.studentId,
        receiptNumber,
        entryType: FeePaymentEntryType.ADJUSTMENT,
        direction: input.direction,
        amount: input.amount,
        paymentMethod: input.paymentMethod,
        idempotencyKey: input.idempotencyKey ?? null,
        recordedById: auth.userId,
        notes: input.reason,
      },
    });

    const updatedRecord = await recalculateFeeRecord(
      tx,
      auth.tenantId,
      feeRecord.id
    );

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "FEE_ADJUSTMENT_RECORDED",
        entityType: "FeePayment",
        entityId: adjustment.id,
        details: {
          direction: input.direction,
          amount: input.amount,
          reason: input.reason,
          receiptNumber,
        },
      },
      tx
    );

    return {
      adjustment: { ...adjustment, amount: Number(adjustment.amount) },
      feeRecord: {
        ...updatedRecord,
        amountDue: Number(updatedRecord.amountDue),
        discountAmount: Number(updatedRecord.discountAmount),
        amountPaid: Number(updatedRecord.amountPaid),
      },
    };
  });
}

export async function listFeePayments(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    paymentMethod?: PaymentMethod;
    studentId?: string;
    search?: string;
  }
) {
  const allowedStudentIds = await getAllowedStudentIdsForRole(auth);
  if (
    filters.studentId &&
    allowedStudentIds !== null &&
    !allowedStudentIds.includes(filters.studentId)
  ) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this student");
  }

  const where: Prisma.FeePaymentWhereInput = {
    tenantId: auth.tenantId,
    ...(filters.paymentMethod ? { paymentMethod: filters.paymentMethod } : {}),
    ...(filters.studentId
      ? { studentId: filters.studentId }
      : allowedStudentIds !== null
        ? { studentId: { in: allowedStudentIds } }
        : {}),
    ...(filters.search
      ? {
          OR: [
            { receiptNumber: { contains: filters.search, mode: "insensitive" } },
            { transactionRef: { contains: filters.search, mode: "insensitive" } },
            {
              student: {
                OR: [
                  { fullName: { contains: filters.search, mode: "insensitive" } },
                  { studentCode: { contains: filters.search, mode: "insensitive" } },
                ],
              },
            },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [total, items] = await Promise.all([
    prisma.feePayment.count({ where }),
    prisma.feePayment.findMany({
      where,
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: filters.limit,
      include: {
        student: {
          select: { id: true, studentCode: true, fullName: true, phone: true },
        },
        feeRecord: {
          select: {
            id: true,
            billingMonth: true,
            billingYear: true,
            course: { select: { name: true, code: true } },
          },
        },
        recordedBy: { select: { id: true, name: true } },
        reversals: { select: { id: true, amount: true, receiptNumber: true } },
      },
    }),
  ]);

  return {
    items: items.map((p) => ({
      ...p,
      amount: Number(p.amount),
      reversals: p.reversals.map((r) => ({ ...r, amount: Number(r.amount) })),
    })),
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

export async function getPaymentReceipt(
  auth: TenantAuthContext,
  paymentId: string
) {
  const payment = await prisma.feePayment.findFirst({
    where: { id: paymentId, tenantId: auth.tenantId },
    include: {
      tenant: {
        select: { name: true, address: true, phone: true, email: true },
      },
      student: {
        select: {
          id: true,
          studentCode: true,
          fullName: true,
          phone: true,
          guardianName: true,
          guardianPhone: true,
        },
      },
      feeRecord: {
        include: {
          course: { select: { name: true, code: true } },
        },
      },
      recordedBy: { select: { name: true } },
    },
  });

  if (!payment) {
    throw new AppError(404, "RECEIPT_NOT_FOUND", "Payment receipt not found");
  }

  const allowedStudentIds = await getAllowedStudentIdsForRole(auth);
  if (
    allowedStudentIds !== null &&
    !allowedStudentIds.includes(payment.studentId)
  ) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this receipt");
  }

  return {
    ...payment,
    amount: Number(payment.amount),
    feeRecord: {
      ...payment.feeRecord,
      amountDue: Number(payment.feeRecord.amountDue),
      discountAmount: Number(payment.feeRecord.discountAmount),
      amountPaid: Number(payment.feeRecord.amountPaid),
    },
  };
}

export async function getFeeCollectionSummary(auth: TenantAuthContext) {
  const [records, payments] = await Promise.all([
    prisma.feeRecord.findMany({
      where: { tenantId: auth.tenantId },
      select: {
        billingYear: true,
        billingMonth: true,
        amountDue: true,
        discountAmount: true,
        amountPaid: true,
        status: true,
      },
    }),
    prisma.feePayment.findMany({
      where: { tenantId: auth.tenantId },
      select: {
        entryType: true,
        direction: true,
        amount: true,
        paymentMethod: true,
      },
    }),
  ]);

  let totalBilled = 0;
  let totalCollected = 0;
  let totalDue = 0;

  const byMonth = new Map<
    string,
    { year: number; month: number; billed: number; collected: number; due: number }
  >();

  for (const r of records) {
    const net = Math.max(0, Number(r.amountDue) - Number(r.discountAmount));
    const paid = Number(r.amountPaid);
    const due = Math.max(0, net - paid);
    totalBilled += net;
    totalCollected += paid;
    totalDue += due;

    const key = `${r.billingYear}-${String(r.billingMonth).padStart(2, "0")}`;
    const m = byMonth.get(key) ?? {
      year: r.billingYear,
      month: r.billingMonth,
      billed: 0,
      collected: 0,
      due: 0,
    };
    m.billed += net;
    m.collected += paid;
    m.due += due;
    byMonth.set(key, m);
  }

  const byMethod: Record<PaymentMethod, number> = {
    CASH: 0,
    BKASH: 0,
    NAGAD: 0,
    BANK_TRANSFER: 0,
  };

  for (const p of payments) {
    const amt = Number(p.amount);
    byMethod[p.paymentMethod] +=
      p.direction === FeeLedgerDirection.CREDIT ? amt : -amt;
  }

  return {
    totals: {
      totalBilled: Number(totalBilled.toFixed(2)),
      totalCollected: Number(totalCollected.toFixed(2)),
      totalDue: Number(totalDue.toFixed(2)),
    },
    byMethod: (Object.keys(byMethod) as PaymentMethod[]).map((method) => ({
      method,
      netCollected: Number(Math.max(0, byMethod[method]).toFixed(2)),
    })),
    byMonth: Array.from(byMonth.values()).sort((a, b) =>
      a.year !== b.year ? a.year - b.year : a.month - b.month
    ),
  };
}
