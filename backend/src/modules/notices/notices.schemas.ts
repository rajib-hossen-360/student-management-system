import { z } from "zod";
import { NoticeAudience, NoticeCategory } from "../../generated/prisma/client.js";
import { paginationQuerySchema } from "../../utils/pagination.js";

export const listNoticesQuerySchema = paginationQuerySchema.extend({
  category: z.nativeEnum(NoticeCategory).optional(),
  targetAudience: z.nativeEnum(NoticeAudience).optional(),
  published: z.enum(["all", "published", "draft"]).default("all"),
  search: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export const createNoticeSchema = z.object({
  title: z.string().trim().min(3, "Title is required").max(180),
  content: z.string().trim().min(5, "Content is required").max(4000),
  category: z.nativeEnum(NoticeCategory).default(NoticeCategory.GENERAL),
  targetAudience: z.nativeEnum(NoticeAudience).default(NoticeAudience.ALL),
  isPublished: z.boolean().default(true),
  isPinned: z.boolean().default(false),
});

export const updateNoticeSchema = createNoticeSchema.partial();
