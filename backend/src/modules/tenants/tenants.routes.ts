import { Router } from "express";
import { prisma } from "../../config/prisma.js";
import {
  authorize,
  requireAuth,
  requireTenantContext,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody } from "../../middleware/validate.js";
import { UserRole, type Prisma } from "../../generated/prisma/client.js";
import { recordAuditLog } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";
import { sendSuccess } from "../../utils/response.js";
import { getTenantAuth } from "../../utils/tenantScope.js";
import { updateInstitutionSettingsSchema } from "./tenants.schemas.js";

export const tenantsRouter = Router();

tenantsRouter.use(requireAuth, requireTenantContext);

tenantsRouter.get(
  "/current",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const tenant = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        customDomain: true,
        tagline: true,
        phone: true,
        email: true,
        address: true,
        websiteConfig: true,
        subscriptionPlan: true,
        isActive: true,
        updatedAt: true,
      },
    });

    if (!tenant) {
      throw new AppError(404, "TENANT_NOT_FOUND", "Institution settings not found");
    }

    return sendSuccess(res, tenant);
  })
);

tenantsRouter.patch(
  "/current",
  authorize(UserRole.CENTER_OWNER),
  validateBody(updateInstitutionSettingsSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const existing = await prisma.tenant.findUnique({
      where: { id: auth.tenantId },
      select: { id: true, websiteConfig: true },
    });
    if (!existing) {
      throw new AppError(404, "TENANT_NOT_FOUND", "Institution not found");
    }

    const currentConfig =
      existing.websiteConfig && typeof existing.websiteConfig === "object"
        ? (existing.websiteConfig as Record<string, unknown>)
        : {};
    const mergedConfig = req.body.websiteConfig
      ? {
          ...currentConfig,
          ...req.body.websiteConfig,
          socialLinks: {
            ...((currentConfig.socialLinks as Record<string, unknown>) ?? {}),
            ...(req.body.websiteConfig.socialLinks ?? {}),
          },
        }
      : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.tenant.update({
        where: { id: auth.tenantId },
        data: {
          ...(req.body.name !== undefined ? { name: req.body.name } : {}),
          ...(req.body.tagline !== undefined ? { tagline: req.body.tagline } : {}),
          ...(req.body.phone !== undefined ? { phone: req.body.phone } : {}),
          ...(req.body.email !== undefined ? { email: req.body.email } : {}),
          ...(req.body.address !== undefined ? { address: req.body.address } : {}),
          ...(mergedConfig !== undefined
            ? { websiteConfig: mergedConfig as Prisma.InputJsonValue }
            : {}),
        },
        select: {
          id: true,
          name: true,
          slug: true,
          customDomain: true,
          tagline: true,
          phone: true,
          email: true,
          address: true,
          websiteConfig: true,
          subscriptionPlan: true,
          isActive: true,
          updatedAt: true,
        },
      });

      await recordAuditLog(
        {
          tenantId: auth.tenantId,
          userId: auth.userId,
          action: "INSTITUTION_SETTINGS_UPDATED",
          entityType: "Tenant",
          entityId: auth.tenantId,
          details: { name: next.name },
        },
        tx
      );

      return next;
    });

    return sendSuccess(res, updated, 200, "Institution settings updated");
  })
);
