import { z } from "zod";
import { SubscriptionPlan } from "../../generated/prisma/client.js";

export const listTenantsQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(["all", "active", "inactive"]).default("all"),
  plan: z.nativeEnum(SubscriptionPlan).optional(),
});

export const updateTenantSchema = z.object({
  isActive: z.boolean().optional(),
  subscriptionPlan: z.nativeEnum(SubscriptionPlan).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(240).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  email: z.string().trim().email().nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
});
