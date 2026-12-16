import { z } from "zod";
import { ExamStatus, ExamType } from "../../generated/prisma/client.js";
import { paginationQuerySchema } from "../../utils/pagination.js";

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const listExamsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  courseId: z.string().trim().optional(),
  batchId: z.string().trim().optional(),
  examType: z.nativeEnum(ExamType).optional(),
  status: z.nativeEnum(ExamStatus).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const createExamSchema = z
  .object({
    title: z.string().trim().min(3, "Examination title is required").max(160),
    examType: z.nativeEnum(ExamType),
    subject: z.string().trim().min(2, "Subject is required").max(100),
    courseId: z.string().min(1, "Course is required"),
    batchId: z.string().min(1, "Batch is required"),
    examDate: isoDateString,
    durationMinutes: z.coerce
      .number()
      .int()
      .min(10, "Duration must be at least 10 minutes")
      .max(600, "Duration cannot exceed 600 minutes")
      .default(60),
    totalMarks: z.coerce.number().positive("Total marks must be > 0").max(1000),
    passMarks: z.coerce.number().min(0, "Pass marks cannot be negative").max(1000),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine((v) => v.passMarks <= v.totalMarks, {
    message: "Passing marks cannot exceed total marks",
    path: ["passMarks"],
  });

export const updateExamSchema = z
  .object({
    title: z.string().trim().min(3).max(160).optional(),
    examType: z.nativeEnum(ExamType).optional(),
    subject: z.string().trim().min(2).max(100).optional(),
    courseId: z.string().min(1).optional(),
    batchId: z.string().min(1).optional(),
    examDate: isoDateString.optional(),
    durationMinutes: z.coerce.number().int().min(10).max(600).optional(),
    totalMarks: z.coerce.number().positive().max(1000).optional(),
    passMarks: z.coerce.number().min(0).max(1000).optional(),
    status: z.enum(["SCHEDULED", "ONGOING", "COMPLETED"]).optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (v) =>
      v.totalMarks === undefined ||
      v.passMarks === undefined ||
      v.passMarks <= v.totalMarks,
    {
      message: "Passing marks cannot exceed total marks",
      path: ["passMarks"],
    }
  );

export const bulkMarksSchema = z.object({
  records: z
    .array(
      z.object({
        studentId: z.string().min(1),
        marksObtained: z.coerce.number().min(0, "Marks cannot be negative"),
        remarks: z.string().trim().max(250).nullable().optional(),
      })
    )
    .min(1, "Enter marks for at least one student"),
});

export const publishExamSchema = z.object({
  publish: z.boolean(),
});

export const correctResultSchema = z.object({
  marksObtained: z.coerce.number().min(0, "Marks cannot be negative"),
  reason: z
    .string()
    .trim()
    .min(5, "Audit correction reason is required (min 5 chars)")
    .max(300),
  remarks: z.string().trim().max(250).nullable().optional(),
});

export const myResultsQuerySchema = z.object({
  studentId: z.string().trim().optional(),
  batchId: z.string().trim().optional(),
  examId: z.string().trim().optional(),
});
