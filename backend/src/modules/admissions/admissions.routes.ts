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
  convertInquirySchema,
  createApplicationSchema,
  createInquirySchema,
  enrollApplicationSchema,
  listApplicationsQuerySchema,
  listInquiriesQuerySchema,
  reviewApplicationSchema,
  updateApplicationSchema,
  updateInquirySchema,
} from "./admissions.schemas.js";
import {
  archiveApplication,
  archiveInquiry,
  convertInquiryToApplication,
  createApplication,
  createInquiry,
  enrollApprovedApplication,
  getAdmissionOverview,
  getApplicationById,
  getInquiryById,
  listApplications,
  listInquiries,
  reviewApplication,
  updateApplication,
  updateInquiry,
} from "./admissions.service.js";

export const admissionsRouter = Router();

admissionsRouter.use(
  requireAuth,
  requireTenantContext,
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF)
);

admissionsRouter.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const data = await getAdmissionOverview(auth);
    return sendSuccess(res, data);
  })
);

admissionsRouter.get(
  "/inquiries",
  validateQuery(listInquiriesQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listInquiries>[1];
    const result = await listInquiries(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

admissionsRouter.post(
  "/inquiries",
  validateBody(createInquirySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await createInquiry(auth, req.body);
    return sendSuccess(res, created, 201, "Admission enquiry created");
  })
);

admissionsRouter.get(
  "/inquiries/:id",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const inquiry = await getInquiryById(auth, String(req.params.id));
    return sendSuccess(res, inquiry);
  })
);

admissionsRouter.patch(
  "/inquiries/:id",
  validateBody(updateInquirySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateInquiry(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Admission enquiry updated");
  })
);

admissionsRouter.delete(
  "/inquiries/:id",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const deleted = await archiveInquiry(auth, String(req.params.id));
    return sendSuccess(res, deleted, 200, "Admission enquiry archived");
  })
);

admissionsRouter.post(
  "/inquiries/:id/convert-application",
  validateBody(convertInquirySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await convertInquiryToApplication(
      auth,
      String(req.params.id),
      req.body
    );
    return sendSuccess(
      res,
      created,
      201,
      "Enquiry converted into admission application"
    );
  })
);

admissionsRouter.get(
  "/applications",
  validateQuery(listApplicationsQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listApplications>[1];
    const result = await listApplications(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

admissionsRouter.post(
  "/applications",
  validateBody(createApplicationSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const created = await createApplication(auth, req.body);
    return sendSuccess(res, created, 201, "Admission application created");
  })
);

admissionsRouter.get(
  "/applications/:id",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const app = await getApplicationById(auth, String(req.params.id));
    return sendSuccess(res, app);
  })
);

admissionsRouter.patch(
  "/applications/:id",
  validateBody(updateApplicationSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateApplication(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Admission application updated");
  })
);

admissionsRouter.post(
  "/applications/:id/review",
  validateBody(reviewApplicationSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await reviewApplication(auth, String(req.params.id), req.body);
    return sendSuccess(res, updated, 200, "Application decision recorded");
  })
);

admissionsRouter.post(
  "/applications/:id/enroll",
  validateBody(enrollApplicationSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const enrolled = await enrollApprovedApplication(
      auth,
      String(req.params.id),
      req.body
    );
    return sendSuccess(
      res,
      enrolled,
      201,
      "Applicant enrolled as student successfully"
    );
  })
);

admissionsRouter.delete(
  "/applications/:id",
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const archived = await archiveApplication(auth, String(req.params.id));
    return sendSuccess(res, archived, 200, "Admission application archived");
  })
);
