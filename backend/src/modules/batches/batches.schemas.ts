import { z } from "zod";
import { BatchStatus, DayOfWeek } from "../../generated/prisma/client.js";
import { paginationQuerySchema } from "../../utils/pagination.js";

const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:mm 24-hour format");

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const listBatchesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  courseId: z.string().trim().optional(),
  teacherId: z.string().trim().optional(),
  status: z.nativeEnum(BatchStatus).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const createBatchSchema = z
  .object({
    code: z.string().trim().min(2).max(40).optional(),
    name: z.string().trim().min(2, "Batch name is required").max(120),
    courseId: z.string().min(1, "Course is required"),
    teacherId: z.string().min(1).nullable().optional(),
    scheduleDays: z.string().trim().min(2, "Schedule days are required").max(120),
    startTime: timeString,
    endTime: timeString,
    room: z.string().trim().max(60).nullable().optional(),
    maxCapacity: z.coerce.number().int().min(1).max(500).default(30),
    startDate: isoDateString.optional(),
    status: z.nativeEnum(BatchStatus).default(BatchStatus.ACTIVE),
  })
  .refine((v) => v.startTime < v.endTime, {
    message: "End time must be after start time",
    path: ["endTime"],
  });

export const updateBatchSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    courseId: z.string().min(1).optional(),
    teacherId: z.string().min(1).nullable().optional(),
    scheduleDays: z.string().trim().min(2).max(120).optional(),
    startTime: timeString.optional(),
    endTime: timeString.optional(),
    room: z.string().trim().max(60).nullable().optional(),
    maxCapacity: z.coerce.number().int().min(1).max(500).optional(),
    startDate: isoDateString.optional(),
    status: z.nativeEnum(BatchStatus).optional(),
  })
  .refine(
    (v) =>
      v.startTime && v.endTime ? v.startTime < v.endTime : true,
    {
      message: "End time must be after start time",
      path: ["endTime"],
    }
  );

export const routineEntrySchema = z
  .object({
    dayOfWeek: z.nativeEnum(DayOfWeek),
    startTime: timeString,
    endTime: timeString,
    subject: z.string().trim().min(1, "Subject is required").max(100),
    teacherId: z.string().min(1).nullable().optional(),
    room: z.string().trim().max(60).nullable().optional(),
  })
  .refine((v) => v.startTime < v.endTime, {
    message: "Routine end time must be after start time",
    path: ["endTime"],
  });

export const replaceRoutineSchema = z.object({
  entries: z.array(routineEntrySchema),
});

export const assignBatchStudentsSchema = z.object({
  studentIds: z.array(z.string().min(1)).min(1, "Select at least one student"),
});
