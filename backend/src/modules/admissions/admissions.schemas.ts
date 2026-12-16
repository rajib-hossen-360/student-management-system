import { z } from "zod";
import {
  ApplicationStatus,
  Gender,
  InquirySource,
  LeadStatus,
} from "../../generated/prisma/client.js";
import { paginationQuerySchema } from "../../utils/pagination.js";

const isoDateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const listInquiriesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: z.nativeEnum(LeadStatus).optional(),
  source: z.nativeEnum(InquirySource).optional(),
  interestedCourseId: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const createInquirySchema = z.object({
  applicantName: z.string().trim().min(2, "Applicant name is required").max(120),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Invalid email").nullable().optional(),
  guardianName: z.string().trim().max(120).nullable().optional(),
  guardianPhone: z.string().trim().max(30).nullable().optional(),
  interestedCourseId: z.string().trim().min(1).nullable().optional(),
  source: z.nativeEnum(InquirySource).default(InquirySource.WALK_IN),
  status: z.nativeEnum(LeadStatus).default(LeadStatus.NEW),
  followUpNotes: z.string().trim().max(1000).nullable().optional(),
  nextFollowUpDate: isoDateString.nullable().optional(),
});

export const updateInquirySchema = createInquirySchema.partial();

export const convertInquirySchema = z.object({
  courseId: z.string().trim().min(1).optional(),
  preferredBatchId: z.string().trim().min(1).nullable().optional(),
  guardianName: z.string().trim().min(2, "Guardian name is required").max(120).optional(),
  guardianPhone: z.string().trim().min(6, "Guardian phone is required").max(30).optional(),
  guardianRelation: z.string().trim().min(2).max(50).default("Guardian"),
  address: z.string().trim().max(255).nullable().optional(),
  gender: z.nativeEnum(Gender).nullable().optional(),
  dateOfBirth: isoDateString.nullable().optional(),
  decisionNotes: z.string().trim().max(500).nullable().optional(),
});

export const listApplicationsQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  status: z.nativeEnum(ApplicationStatus).optional(),
  courseId: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const createApplicationSchema = z.object({
  applicantName: z.string().trim().min(2, "Applicant name is required").max(120),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Invalid email").nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
  gender: z.nativeEnum(Gender).nullable().optional(),
  dateOfBirth: isoDateString.nullable().optional(),
  guardianName: z.string().trim().min(2, "Guardian name is required").max(120),
  guardianPhone: z.string().trim().min(6, "Guardian phone is required").max(30),
  guardianRelation: z.string().trim().min(2).max(50).default("Guardian"),
  courseId: z.string().min(1, "Desired course is required"),
  preferredBatchId: z.string().trim().min(1).nullable().optional(),
  inquiryId: z.string().trim().min(1).nullable().optional(),
  decisionNotes: z.string().trim().max(500).nullable().optional(),
});

export const updateApplicationSchema = z.object({
  applicantName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(6).max(30).optional(),
  email: z.string().trim().email("Invalid email").nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
  gender: z.nativeEnum(Gender).nullable().optional(),
  dateOfBirth: isoDateString.nullable().optional(),
  guardianName: z.string().trim().min(2).max(120).optional(),
  guardianPhone: z.string().trim().min(6).max(30).optional(),
  guardianRelation: z.string().trim().min(2).max(50).optional(),
  courseId: z.string().min(1).optional(),
  preferredBatchId: z.string().trim().min(1).nullable().optional(),
  status: z.enum(["PENDING", "UNDER_REVIEW"]).optional(),
  decisionNotes: z.string().trim().max(500).nullable().optional(),
});

export const reviewApplicationSchema = z.object({
  decision: z.enum(["UNDER_REVIEW", "APPROVED", "REJECTED"]),
  decisionNotes: z.string().trim().max(500).nullable().optional(),
});

export const enrollApplicationSchema = z.object({
  primaryCourseId: z.string().trim().min(1).optional(),
  batchIds: z.array(z.string().min(1)).optional().default([]),
  admissionDate: isoDateString.optional(),
  createAdmissionFeeBill: z.boolean().default(false),
});
