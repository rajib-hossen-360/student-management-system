import { Router } from "express";
import {
  authorize,
  requireAuth,
  requireTenantContext,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import { UserRole } from "../../generated/prisma/client.js";
import { sendSuccess } from "../../utils/response.js";
import { getTenantAuth } from "../../utils/tenantScope.js";
import {
  attendanceHistoryQuerySchema,
  attendanceReportQuerySchema,
  attendanceSheetQuerySchema,
  bulkAttendanceSchema,
} from "./attendance.schemas.js";
import {
  getAttendanceReport,
  getAttendanceSheet,
  listAttendanceHistory,
  recordBulkAttendance,
} from "./attendance.service.js";

export const attendanceRouter = Router();

attendanceRouter.use(requireAuth, requireTenantContext);

attendanceRouter.get(
  "/sheet",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF, UserRole.TEACHER),
  validateQuery(attendanceSheetQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const { batchId, date } = req.query as { batchId: string; date: string };
    const sheet = await getAttendanceSheet(auth, batchId, date);
    return sendSuccess(res, sheet);
  })
);

attendanceRouter.get(
  "/",
  validateQuery(attendanceHistoryQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<
      typeof listAttendanceHistory
    >[1];
    const result = await listAttendanceHistory(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

attendanceRouter.post(
  "/bulk",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF, UserRole.TEACHER),
  validateBody(bulkAttendanceSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await recordBulkAttendance(auth, req.body);
    return sendSuccess(res, result, 200, "Attendance saved successfully");
  })
);

attendanceRouter.get(
  "/report",
  validateQuery(attendanceReportQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<
      typeof getAttendanceReport
    >[1];
    const report = await getAttendanceReport(auth, filters);
    return sendSuccess(res, report);
  })
);
