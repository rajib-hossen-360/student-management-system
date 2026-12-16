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
  createCourseSchema,
  listCoursesQuerySchema,
  updateCourseSchema,
} from "./courses.schemas.js";
import {
  archiveCourse,
  createCourse,
  getCourseDetails,
  listCourses,
  updateCourse,
} from "./courses.service.js";

export const coursesRouter = Router();

coursesRouter.use(requireAuth, requireTenantContext);

coursesRouter.get(
  "/",
  authorize(
    UserRole.CENTER_OWNER,
    UserRole.ADMIN_STAFF,
    UserRole.TEACHER,
    UserRole.STUDENT
  ),
  validateQuery(listCoursesQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listCourses>[1];
    const result = await listCourses(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

coursesRouter.post(
  "/",
  authorize(UserRole.CENTER_OWNER),
  validateBody(createCourseSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await createCourse(auth, req.body);
    return sendSuccess(res, created, 201, "Course created successfully");
  })
);

coursesRouter.get(
  "/:id",
  authorize(
    UserRole.CENTER_OWNER,
    UserRole.ADMIN_STAFF,
    UserRole.TEACHER,
    UserRole.STUDENT
  ),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const details = await getCourseDetails(auth, String(req.params.id));
    return sendSuccess(res, details);
  })
);

coursesRouter.patch(
  "/:id",
  authorize(UserRole.CENTER_OWNER),
  validateBody(updateCourseSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateCourse(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Course updated successfully");
  })
);

coursesRouter.delete(
  "/:id",
  authorize(UserRole.CENTER_OWNER),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await archiveCourse(auth, String(req.params.id));
    return sendSuccess(res, result, 200, "Course archived successfully");
  })
);
