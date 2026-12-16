import { Router } from "express";
import { requireAuth, requirePlatformAdmin } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import { sendSuccess } from "../../utils/response.js";
import { listTenantsQuerySchema, updateTenantSchema } from "./platform.schemas.js";
import {
  getPlatformOverview,
  getTenantDetails,
  listTenants,
  updateTenant,
} from "./platform.service.js";

export const platformRouter = Router();

platformRouter.use(requireAuth, requirePlatformAdmin);

platformRouter.get(
  "/overview",
  asyncHandler(async (_req, res) => {
    const overview = await getPlatformOverview();
    return sendSuccess(res, overview);
  })
);

platformRouter.get(
  "/tenants",
  validateQuery(listTenantsQuerySchema),
  asyncHandler(async (req, res) => {
    const query = req.query as unknown as {
      search?: string;
      status: "all" | "active" | "inactive";
      plan?: "STARTER" | "PROFESSIONAL" | "COMPLETE";
    };
    const tenants = await listTenants(query);
    return sendSuccess(res, tenants);
  })
);

platformRouter.get(
  "/tenants/:id",
  asyncHandler(async (req, res) => {
    const tenant = await getTenantDetails(String(req.params.id));
    return sendSuccess(res, tenant);
  })
);

platformRouter.patch(
  "/tenants/:id",
  validateBody(updateTenantSchema),
  asyncHandler(async (req, res) => {
    const updated = await updateTenant(
      String(req.params.id),
      req.auth!.userId,
      req.body
    );
    return sendSuccess(res, updated, 200, "Tenant updated successfully");
  })
);
