import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../utils/errors.js";
import { sendError } from "../utils/response.js";

export function asyncHandler<TReq extends Request = Request>(
  fn: (req: TReq, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as TReq, res, next)).catch(next);
  };
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    return sendError(
      res,
      400,
      "VALIDATION_ERROR",
      "Invalid request input",
      err.flatten()
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return sendError(
        res,
        409,
        "DUPLICATE_RECORD",
        "A record with this unique value already exists"
      );
    }
    if (err.code === "P2003") {
      return sendError(
        res,
        400,
        "RELATIONAL_CONSTRAINT_ERROR",
        "Referenced record does not exist or belongs to a different tenant"
      );
    }
    if (err.code === "P2025") {
      return sendError(res, 404, "NOT_FOUND", "Requested record not found");
    }
  }

  const message =
    env.NODE_ENV === "development" && err instanceof Error
      ? err.message
      : "An unexpected server error occurred";

  if (env.NODE_ENV !== "test") {
    console.error("Unhandled error:", err);
  }

  return sendError(res, 500, "INTERNAL_SERVER_ERROR", message);
}
