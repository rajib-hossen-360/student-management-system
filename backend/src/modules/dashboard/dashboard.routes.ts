import { Router } from "express";
import { requireAuth, requireTenantContext } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { sendSuccess } from "../../utils/response.js";
import { getTenantAuth } from "../../utils/tenantScope.js";
import { getDashboardOverview } from "./dashboard.service.js";

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth, requireTenantContext);

dashboardRouter.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const data = await getDashboardOverview(auth);
    return sendSuccess(res, data);
  })
);
