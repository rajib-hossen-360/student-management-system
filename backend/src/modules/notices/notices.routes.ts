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
  createNoticeSchema,
  listNoticesQuerySchema,
  updateNoticeSchema,
} from "./notices.schemas.js";
import {
  archiveNotice,
  createNotice,
  listNotices,
  updateNotice,
} from "./notices.service.js";

export const noticesRouter = Router();

noticesRouter.use(requireAuth, requireTenantContext);

noticesRouter.get(
  "/",
  validateQuery(listNoticesQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listNotices>[1];
    const result = await listNotices(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

noticesRouter.post(
  "/",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(createNoticeSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await createNotice(auth, req.body);
    return sendSuccess(res, created, 201, "Notice created successfully");
  })
);

noticesRouter.patch(
  "/:id",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(updateNoticeSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateNotice(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Notice updated successfully");
  })
);

noticesRouter.delete(
  "/:id",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await archiveNotice(auth, String(req.params.id));
    return sendSuccess(res, result, 200, "Notice archived successfully");
  })
);
