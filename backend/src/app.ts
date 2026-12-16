import cors from "cors";
import express from "express";
import * as helmetPkg from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { AppError } from "./utils/errors.js";
import { admissionsRouter } from "./modules/admissions/admissions.routes.js";
import { attendanceRouter } from "./modules/attendance/attendance.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { batchesRouter } from "./modules/batches/batches.routes.js";
import { coursesRouter } from "./modules/courses/courses.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";
import { examsRouter } from "./modules/exams/exams.routes.js";
import { feesRouter } from "./modules/fees/fees.routes.js";
import { noticesRouter } from "./modules/notices/notices.routes.js";
import { platformRouter } from "./modules/platform/platform.routes.js";
import { studentsRouter } from "./modules/students/students.routes.js";
import { teachersRouter } from "./modules/teachers/teachers.routes.js";
import { tenantsRouter } from "./modules/tenants/tenants.routes.js";
import { sendError, sendSuccess } from "./utils/response.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  const helmetMiddleware = (
    typeof helmetPkg === "function"
      ? helmetPkg
      : (helmetPkg as unknown as { default: () => express.RequestHandler })
          .default
  ) as () => express.RequestHandler;
  app.use(helmetMiddleware());
  const configuredOrigins = env.CORS_ORIGIN.split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        const normalizedOrigin = origin?.replace(/\/+$/, "");
        if (!normalizedOrigin || configuredOrigins.includes(normalizedOrigin)) {
          callback(null, true);
          return;
        }
        if (
          env.NODE_ENV !== "production" &&
          /^http:\/\/(localhost|127\.0\.0\.1):3\d{3}$/.test(normalizedOrigin)
        ) {
          callback(null, true);
          return;
        }
        callback(
          new AppError(403, "CORS_FORBIDDEN", "Origin not allowed by CORS")
        );
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));
  if (env.NODE_ENV !== "test") {
    app.use(morgan("dev"));
  }

  app.get("/api/v1/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return sendSuccess(res, {
        status: "ok",
        service: "bfcc-backend",
        database: "connected",
      });
    } catch (error) {
      return sendError(
        res,
        503,
        "DATABASE_UNAVAILABLE",
        "Database connection failed",
        env.NODE_ENV === "development" ? String(error) : undefined
      );
    }
  });

  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/platform", platformRouter);
  app.use("/api/v1/dashboard", dashboardRouter);
  app.use("/api/v1/students", studentsRouter);
  app.use("/api/v1/teachers", teachersRouter);
  app.use("/api/v1/courses", coursesRouter);
  app.use("/api/v1/batches", batchesRouter);
  app.use("/api/v1/attendance", attendanceRouter);
  app.use("/api/v1/fees", feesRouter);
  app.use("/api/v1/admissions", admissionsRouter);
  app.use("/api/v1/exams", examsRouter);
  app.use("/api/v1/notices", noticesRouter);
  app.use("/api/v1/tenants", tenantsRouter);

  app.use((_req, res) => {
    return sendError(res, 404, "NOT_FOUND", "Requested endpoint not found");
  });

  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
