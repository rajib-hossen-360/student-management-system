import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import {
  changePasswordRateLimiter,
  loginRateLimiter,
} from "../../middleware/rateLimit.js";
import { validateBody } from "../../middleware/validate.js";
import { recordAuditLog } from "../../utils/audit.js";
import { sendSuccess } from "../../utils/response.js";
import { changePasswordSchema, loginSchema } from "./auth.schemas.js";
import {
  changeUserPassword,
  getCurrentUserProfile,
  loginUser,
} from "./auth.service.js";

export const authRouter = Router();

authRouter.post(
  "/login",
  loginRateLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await loginUser(req.body.email, req.body.password);
    return sendSuccess(res, result, 200, "Signed in successfully");
  })
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const profile = await getCurrentUserProfile(req.auth!);
    return sendSuccess(res, profile);
  })
);

authRouter.post(
  "/change-password",
  requireAuth,
  changePasswordRateLimiter,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const result = await changeUserPassword(
      req.auth!,
      req.body.currentPassword,
      req.body.newPassword
    );
    return sendSuccess(res, result, 200, "Password changed successfully");
  })
);

authRouter.post(
  "/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    await recordAuditLog({
      tenantId: req.auth!.tenantId,
      userId: req.auth!.userId,
      action: "USER_LOGOUT",
      entityType: "User",
      entityId: req.auth!.userId,
    });
    return sendSuccess(res, { loggedOut: true }, 200, "Signed out successfully");
  })
);
