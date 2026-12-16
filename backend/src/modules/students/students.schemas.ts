import { z } from "zod";
import {
  EnrollmentStatus,
  Gender,
  StudentStatus,
} from "../../generated/prisma/client.js";
import { paginationQuerySchema } from "../../utils/pagination.js";

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const listStudentsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  courseId: z.string().trim().optional(),
  batchId: z.string().trim().optional(),
  status: z.nativeEnum(StudentStatus).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const createStudentSchema = z.object({
  studentCode: z.string().trim().min(3).max(40).optional(),
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Invalid email").nullable().optional(),
  avatarUrl: z.string().trim().url().nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
  dateOfBirth: isoDateString.nullable().optional(),
  gender: z.nativeEnum(Gender).nullable().optional(),
  guardianName: z.string().trim().min(2, "Guardian name is required").max(120),
  guardianPhone: z.string().trim().min(6, "Guardian phone is required").max(30),
  guardianRelation: z.string().trim().min(2).max(50).default("Guardian"),
  admissionDate: isoDateString.optional(),
  primaryCourseId: z.string().min(1, "Primary course is required"),
  status: z.nativeEnum(StudentStatus).default(StudentStatus.ACTIVE),
  batchIds: z.array(z.string().min(1)).optional().default([]),
  guardianUserId: z.string().min(1).nullable().optional(),
});

export const updateStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  email: z.string().trim().email().nullable().optional(),
  avatarUrl: z.string().trim().url().nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
  dateOfBirth: isoDateString.nullable().optional(),
  gender: z.nativeEnum(Gender).nullable().optional(),
  guardianName: z.string().trim().min(2).max(120).optional(),
  guardianPhone: z.string().trim().min(6).max(30).optional(),
  guardianRelation: z.string().trim().min(2).max(50).optional(),
  admissionDate: isoDateString.optional(),
  primaryCourseId: z.string().min(1).optional(),
  status: z.nativeEnum(StudentStatus).optional(),
});

export const enrollBatchSchema = z.object({
  batchId: z.string().min(1, "Batch is required"),
  notes: z.string().trim().max(255).nullable().optional(),
});

export const updateBatchEnrollmentSchema = z.object({
  status: z.nativeEnum(EnrollmentStatus),
  notes: z.string().trim().max(255).nullable().optional(),
});

export const linkGuardianSchema = z.object({
  guardianUserId: z.string().min(1, "Guardian account is required"),
  relationship: z.string().trim().min(2).max(50).default("Guardian"),
  isPrimary: z.boolean().default(true),
});
