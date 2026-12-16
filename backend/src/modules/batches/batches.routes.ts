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
  assignBatchStudentsSchema,
  createBatchSchema,
  listBatchesQuerySchema,
  replaceRoutineSchema,
  updateBatchSchema,
} from "./batches.schemas.js";
import {
  archiveBatch,
  assignStudentsToBatch,
  createBatch,
  getBatchDetails,
  listBatches,
  replaceBatchRoutine,
  updateBatch,
} from "./batches.service.js";

export const batchesRouter = Router();

batchesRouter.use(requireAuth, requireTenantContext);

batchesRouter.get(
  "/",
  validateQuery(listBatchesQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listBatches>[1];
    const result = await listBatches(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

batchesRouter.post(
  "/",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(createBatchSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await createBatch(auth, req.body);
    return sendSuccess(res, created, 201, "Batch created successfully");
  })
);

batchesRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const details = await getBatchDetails(auth, String(req.params.id));
    return sendSuccess(res, details);
  })
);

batchesRouter.patch(
  "/:id",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(updateBatchSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateBatch(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Batch updated successfully");
  })
);

batchesRouter.put(
  "/:id/routine",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(replaceRoutineSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const routine = await replaceBatchRoutine(
      auth,
      String(req.params.id),
      req.body.entries
    );
    return sendSuccess(res, routine, 200, "Class routine updated successfully");
  })
);

batchesRouter.post(
  "/:id/students",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(assignBatchStudentsSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await assignStudentsToBatch(
      auth,
      String(req.params.id),
      req.body.studentIds
    );
    return sendSuccess(res, result, 200, "Students assigned to batch");
  })
);

batchesRouter.delete(
  "/:id",
  authorize(UserRole.CENTER_OWNER),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await archiveBatch(auth, String(req.params.id));
    return sendSuccess(res, result, 200, "Batch archived successfully");
  })
);
