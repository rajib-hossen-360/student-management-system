import { z } from "zod";
import {
  FeeLedgerDirection,
  FeeStatus,
  PaymentMethod,
} from "../../generated/prisma/client.js";
import { paginationQuerySchema } from "../../utils/pagination.js";

export const listFeesQuerySchema = paginationQuerySchema.extend({
  billingMonth: z.coerce.number().int().min(1).max(12).optional(),
  billingYear: z.coerce.number().int().min(2020).max(2100).optional(),
  status: z.nativeEnum(FeeStatus).optional(),
  courseId: z.string().trim().optional(),
  studentId: z.string().trim().optional(),
  search: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const generateFeesSchema = z.object({
  billingMonth: z.coerce.number().int().min(1).max(12),
  billingYear: z.coerce.number().int().min(2020).max(2100),
  dueDay: z.coerce.number().int().min(1).max(28).optional(),
  courseId: z.string().min(1).optional(),
  studentId: z.string().min(1).optional(),
});

export const updateDiscountSchema = z.object({
  discountAmount: z.coerce.number().min(0).max(1000000),
  notes: z.string().trim().max(255).nullable().optional(),
});

export const recordPaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than zero"),
  paymentMethod: z.nativeEnum(PaymentMethod),
  transactionRef: z.string().trim().max(120).nullable().optional(),
  paidAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
    .optional(),
  notes: z.string().trim().max(255).nullable().optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const reversePaymentSchema = z.object({
  amount: z.coerce.number().positive().optional(),
  reason: z.string().trim().min(3, "Reversal reason is required").max(255),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const createAdjustmentSchema = z.object({
  amount: z.coerce.number().positive("Adjustment amount must be positive"),
  direction: z.nativeEnum(FeeLedgerDirection),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  reason: z.string().trim().min(3, "Adjustment reason is required").max(255),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const listPaymentsQuerySchema = paginationQuerySchema.extend({
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  studentId: z.string().trim().optional(),
  search: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
