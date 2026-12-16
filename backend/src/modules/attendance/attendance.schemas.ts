import { z } from "zod";
import { AttendanceStatus } from "../../generated/prisma/client.js";
import { paginationQuerySchema } from "../../utils/pagination.js";

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const attendanceSheetQuerySchema = z.object({
  batchId: z.string().min(1, "Batch is required"),
  date: isoDateString,
});

export const attendanceHistoryQuerySchema = paginationQuerySchema.extend({
  batchId: z.string().trim().optional(),
  studentId: z.string().trim().optional(),
  status: z.nativeEnum(AttendanceStatus).optional(),
  from: isoDateString.optional(),
  to: isoDateString.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export const bulkAttendanceSchema = z.object({
  batchId: z.string().min(1, "Batch is required"),
  date: isoDateString,
  mode: z.enum(["upsert", "create_only"]).default("upsert"),
  records: z
    .array(
      z.object({
        studentId: z.string().min(1),
        status: z.nativeEnum(AttendanceStatus),
        remarks: z.string().trim().max(200).nullable().optional(),
      })
    )
    .min(1, "At least one student attendance record is required"),
});

export const attendanceReportQuerySchema = z.object({
  batchId: z.string().trim().optional(),
  studentId: z.string().trim().optional(),
  from: isoDateString.optional(),
  to: isoDateString.optional(),
});
