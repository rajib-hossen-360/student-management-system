import { z } from "zod";
import { paginationQuerySchema } from "../../utils/pagination.js";

export const listCoursesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const createCourseSchema = z.object({
  code: z.string().trim().min(2, "Course code is required").max(40),
  name: z.string().trim().min(2, "Course name is required").max(120),
  category: z.string().trim().min(2, "Category is required").max(80),
  description: z.string().trim().max(1000).nullable().optional(),
  durationMonths: z.coerce.number().int().min(1).max(60),
  monthlyFee: z.coerce.number().min(0).max(1000000),
  admissionFee: z.coerce.number().min(0).max(1000000).default(0),
  isActive: z.boolean().default(true),
});

export const updateCourseSchema = createCourseSchema.partial();
