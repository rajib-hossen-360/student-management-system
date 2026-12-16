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
  createAdjustmentSchema,
  generateFeesSchema,
  listFeesQuerySchema,
  listPaymentsQuerySchema,
  recordPaymentSchema,
  reversePaymentSchema,
  updateDiscountSchema,
} from "./fees.schemas.js";
import {
  createFeeAdjustment,
  generateMonthlyFees,
  getFeeCollectionSummary,
  getPaymentReceipt,
  listFeePayments,
  listFeeRecords,
  recordFeePayment,
  reverseFeePayment,
  updateFeeDiscount,
} from "./fees.service.js";

export const feesRouter = Router();

feesRouter.use(requireAuth, requireTenantContext);

feesRouter.get(
  "/summary",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const summary = await getFeeCollectionSummary(auth);
    return sendSuccess(res, summary);
  })
);

feesRouter.get(
  "/payments",
  authorize(
    UserRole.CENTER_OWNER,
    UserRole.ADMIN_STAFF,
    UserRole.STUDENT,
    UserRole.GUARDIAN
  ),
  validateQuery(listPaymentsQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listFeePayments>[1];
    const result = await listFeePayments(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

feesRouter.get(
  "/payments/:paymentId/receipt",
  authorize(
    UserRole.CENTER_OWNER,
    UserRole.ADMIN_STAFF,
    UserRole.STUDENT,
    UserRole.GUARDIAN
  ),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const receipt = await getPaymentReceipt(auth, String(req.params.paymentId));
    return sendSuccess(res, receipt);
  })
);

feesRouter.post(
  "/payments/:paymentId/reverse",
  authorize(UserRole.CENTER_OWNER),
  validateBody(reversePaymentSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await reverseFeePayment(
      auth,
      String(req.params.paymentId),
      req.body
    );
    return sendSuccess(res, result, 201, "Payment reversal recorded");
  })
);

feesRouter.get(
  "/",
  authorize(
    UserRole.CENTER_OWNER,
    UserRole.ADMIN_STAFF,
    UserRole.STUDENT,
    UserRole.GUARDIAN
  ),
  validateQuery(listFeesQuerySchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const filters = req.query as unknown as Parameters<typeof listFeeRecords>[1];
    const result = await listFeeRecords(auth, filters);
    return sendSuccess(res, result.items, 200, undefined, {
      pagination: result.pagination,
    });
  })
);

feesRouter.post(
  "/generate",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(generateFeesSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await generateMonthlyFees(auth, req.body);
    return sendSuccess(res, result, 201, "Monthly fee generation completed");
  })
);

feesRouter.patch(
  "/:id/discount",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(updateDiscountSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const updated = await updateFeeDiscount(
      auth,
      String(req.params.id),
      req.body
    );
    return sendSuccess(res, updated, 200, "Discount updated successfully");
  })
);

feesRouter.post(
  "/:id/payments",
  authorize(UserRole.CENTER_OWNER, UserRole.ADMIN_STAFF),
  validateBody(recordPaymentSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await recordFeePayment(
      auth,
      String(req.params.id),
      req.body
    );
    return sendSuccess(res, result, 201, "Payment recorded successfully");
  })
);

feesRouter.post(
  "/:id/adjustments",
  authorize(UserRole.CENTER_OWNER),
  validateBody(createAdjustmentSchema),
  asyncHandler(async (req, res) => {
    const auth = getTenantAuth(req);
    const result = await createFeeAdjustment(
      auth,
      String(req.params.id),
      req.body
    );
    return sendSuccess(res, result, 201, "Ledger adjustment recorded");
  })
);
