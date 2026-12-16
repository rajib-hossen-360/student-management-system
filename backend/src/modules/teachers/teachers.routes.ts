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
  createTeacherSchema,
  listTeachersQuerySchema,
  updateTeacherSchema,
} from "./teachers.schemas.js";
import {
  archiveTeacher,
  createTeacher,
  getTeacherProfile,
  listTeachers,
  updateTeacher,
} from "./teachers.service.js";

export const teachersRouter = Router();

teachersRouter.use(requireAuth, requireTenantContext);

teachersRouter.get(
  "/",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF, UserRole.TEACHER),
  validateQuery(listTeachersQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listTeachers>[1];
    const result = await listTeachers(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

teachersRouter.post(
  "/",
  authorize(UserRole.CENTER_OWNER),
  validateBody(createTeacherSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await createTeacher(auth, req.body);
    return sendSuccess(res, created, 201, "Teacher created successfully");
  })
);

teachersRouter.get(
  "/:id",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF, UserRole.TEACHER),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const profile = await getTeacherProfile(auth, String(req.params.id));
    return sendSuccess(res, profile);
  })
);

teachersRouter.patch(
  "/:id",
  authorize(UserRole.CENTER_OWNER),
  validateBody(updateTeacherSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateTeacher(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Teacher updated successfully");
  })
);

teachersRouter.delete(
  "/:id",
  authorize(UserRole.CENTER_OWNER),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await archiveTeacher(auth, String(req.params.id));
    return sendSuccess(res, result, 200, "Teacher archived successfully");
  })
);
