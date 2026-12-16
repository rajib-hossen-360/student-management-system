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
  bulkMarksSchema,
  correctResultSchema,
  createExamSchema,
  listExamsQuerySchema,
  myResultsQuerySchema,
  publishExamSchema,
  updateExamSchema,
} from "./exams.schemas.js";
import {
  archiveExam,
  correctExamResult,
  createExam,
  getExamDetails,
  getExamMarksSheet,
  getExamMeritList,
  getStudentOrMyResults,
  listExams,
  publishOrUnpublishExam,
  saveBulkMarks,
  updateExam,
} from "./exams.service.js";

export const examsRouter = Router();

examsRouter.use(requireAuth, requireTenantContext);

examsRouter.get(
  "/results/my",
  validateQuery(myResultsQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<
      typeof getStudentOrMyResults
    >[1];
    const results = await getStudentOrMyResults(auth, filters);
    return sendSuccess(res, results);
  })
);

examsRouter.get(
  "/",
  validateQuery(listExamsQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listExams>[1];
    const result = await listExams(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

examsRouter.post(
  "/",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF, UserRole.TEACHER),
  validateBody(createExamSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await createExam(auth, req.body);
    return sendSuccess(res, created, 201, "Examination created successfully");
  })
);

examsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const exam = await getExamDetails(auth, String(req.params.id));
    return sendSuccess(res, exam);
  })
);

examsRouter.patch(
  "/:id",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF, UserRole.TEACHER),
  validateBody(updateExamSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateExam(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Examination updated successfully");
  })
);

examsRouter.delete(
  "/:id",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const archived = await archiveExam(auth, String(req.params.id));
    return sendSuccess(res, archived, 200, "Examination archived");
  })
);

examsRouter.get(
  "/:id/marks-sheet",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF, UserRole.TEACHER),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const sheet = await getExamMarksSheet(auth, String(req.params.id));
    return sendSuccess(res, sheet);
  })
);

examsRouter.post(
  "/:id/marks",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF, UserRole.TEACHER),
  validateBody(bulkMarksSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const saved = await saveBulkMarks(auth, String(req.params.id), req.body);
    return sendSuccess(res, saved, 200, "Examination marks saved");
  })
);

examsRouter.post(
  "/:id/publish",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(publishExamSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await publishOrUnpublishExam(
      auth,
      String(req.params.id),
      req.body.publish
    );
    return sendSuccess(
      res,
      updated,
      200,
      req.body.publish ? "Examination results published" : "Results unpublished"
    );
  })
);

examsRouter.patch(
  "/:id/results/:resultId/correct",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(correctResultSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const corrected = await correctExamResult(
      auth,
      String(req.params.id),
      String(req.params.resultId),
      req.body
    );
    return sendSuccess(
      res,
      corrected,
      200,
      "Published result corrected and merit ranks recalculated"
    );
  })
);

examsRouter.get(
  "/:id/merit-list",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const data = await getExamMeritList(auth, String(req.params.id));
    return sendSuccess(res, data);
  })
);
