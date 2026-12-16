import { z } from "zod";
import { TeacherStatus } from "../../generated/prisma/client.js";
import { paginationQuerySchema } from "../../utils/pagination.js";

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const listTeachersQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: z.nativeEnum(TeacherStatus).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const createTeacherSchema = z.object({
  employeeCode: z.string().trim().min(3).max(40).optional(),
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Invalid email").nullable().optional(),
  qualification: z.string().trim().min(2, "Qualification is required").max(160),
  subjects: z.array(z.string().trim().min(1)).min(1, "Assign at least one subject"),
  bio: z.string().trim().max(500).nullable().optional(),
  joinDate: isoDateString.optional(),
  status: z.nativeEnum(TeacherStatus).default(TeacherStatus.ACTIVE),
  assignedBatchIds: z.array(z.string().min(1)).optional().default([]),
});

export const updateTeacherSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  email: z.string().trim().email().nullable().optional(),
  qualification: z.string().trim().min(2).max(160).optional(),
  subjects: z.array(z.string().trim().min(1)).min(1).optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  joinDate: isoDateString.optional(),
  status: z.nativeEnum(TeacherStatus).optional(),
  assignedBatchIds: z.array(z.string().min(1)).optional(),
});
