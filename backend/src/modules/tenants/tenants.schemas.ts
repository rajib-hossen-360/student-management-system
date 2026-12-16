import { z } from "zod";

export const updateInstitutionSettingsSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(240).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email("Invalid email").nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
  websiteConfig: z
    .object({
      logoUrl: z.string().trim().max(300).nullable().optional(),
      logoText: z.string().trim().max(10).optional(),
      establishedYear: z.coerce.number().int().min(1900).max(2100).optional(),
      academicSession: z.string().trim().max(40).optional(),
      defaultFeeDueDay: z.coerce.number().int().min(1).max(28).optional(),
      receiptPrefix: z.string().trim().max(16).optional(),
      officeHours: z.string().trim().max(120).optional(),
      heroHeadline: z.string().trim().max(240).optional(),
      heroSubheadline: z.string().trim().max(500).optional(),
      socialLinks: z
        .object({
          facebook: z.string().trim().max(255).optional(),
          youtube: z.string().trim().max(255).optional(),
        })
        .optional(),
    })
    .optional(),
});
