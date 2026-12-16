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
    const selectedStudentId =
      typeof req.query.studentId === "string" &&
      req.query.studentId.trim().length > 0
        ? req.query.studentId.trim()
        : undefined;
    const data = await getDashboardOverview(auth, selectedStudentId);
    return sendSuccess(res, data);
  })
);
