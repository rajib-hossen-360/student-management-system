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
  createStudentSchema,
  enrollBatchSchema,
  linkGuardianSchema,
  listStudentsQuerySchema,
  updateBatchEnrollmentSchema,
  updateStudentSchema,
} from "./students.schemas.js";
import {
  archiveStudent,
  createStudent,
  enrollStudentInBatch,
  getStudentProfile,
  linkGuardianToStudent,
  listGuardianOptions,
  listStudents,
  unlinkGuardianFromStudent,
  updateStudent,
  updateStudentBatchEnrollment,
} from "./students.service.js";

export const studentsRouter = Router();

studentsRouter.use(requireAuth, requireTenantContext);

studentsRouter.get(
  "/guardians/options",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const guardians = await listGuardianOptions(auth);
    return sendSuccess(res, guardians);
  })
);

studentsRouter.get(
  "/",
  validateQuery(listStudentsQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listStudents>[1];
    const result = await listStudents(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

studentsRouter.post(
  "/",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(createStudentSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await createStudent(auth, req.body);
    return sendSuccess(res, created, 201, "Student registered successfully");
  })
);

studentsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const profile = await getStudentProfile(auth, String(req.params.id));
    return sendSuccess(res, profile);
  })
);

studentsRouter.patch(
  "/:id",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(updateStudentSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateStudent(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Student updated successfully");
  })
);

studentsRouter.post(
  "/:id/batches",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(enrollBatchSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const enrollment = await enrollStudentInBatch(
      auth,
      String(req.params.id),
      req.body
    );
    return sendSuccess(res, enrollment, 201, "Student enrolled in batch");
  })
);

studentsRouter.patch(
  "/:id/batches/:batchId",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(updateBatchEnrollmentSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateStudentBatchEnrollment(
      auth,
      String(req.params.id),
      String(req.params.batchId),
      req.body
    );
    return sendSuccess(res, updated, 200, "Batch enrollment updated");
  })
);

studentsRouter.post(
  "/:id/guardians",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(linkGuardianSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const link = await linkGuardianToStudent(
      auth,
      String(req.params.id),
      req.body
    );
    return sendSuccess(res, link, 201, "Guardian linked to student");
  })
);

studentsRouter.delete(
  "/:id/guardians/:guardianUserId",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await unlinkGuardianFromStudent(
      auth,
      String(req.params.id),
      String(req.params.guardianUserId)
    );
    return sendSuccess(res, result, 200, "Guardian unlinked");
  })
);

studentsRouter.delete(
  "/:id",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await archiveStudent(auth, String(req.params.id));
    return sendSuccess(res, result, 200, "Student archived successfully");
  })
);
