import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";
import { UserRole } from "../generated/prisma/client.js";
import type { AuthContext } from "../types/express.js";
import { AppError } from "../utils/errors.js";

interface JwtTokenPayload {
  sub: string;
  role: UserRole;
  tenantId: string | null;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication token is required");
    }

    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication token is empty");
    }

    let decoded: JwtTokenPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as JwtTokenPayload;
    } catch {
      throw new AppError(401, "INVALID_TOKEN", "Invalid or expired authentication token");
    }

    if (!decoded?.sub) {
      throw new AppError(401, "INVALID_TOKEN", "Malformed authentication token");
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        tenantId: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
            isActive: true,
            subscriptionPlan: true,
          },
        },
        teacherProfile: {
          select: { id: true, deletedAt: true },
        },
        studentProfile: {
          select: { id: true, deletedAt: true },
        },
      },
    });

    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "User account no longer exists");
    }

    if (!user.isActive) {
      throw new AppError(403, "ACCOUNT_INACTIVE", "This user account has been deactivated");
    }

    if (user.role === UserRole.SUPER_ADMIN) {
      if (user.tenantId !== null) {
        throw new AppError(403, "INVALID_TENANT_STATE", "Super Admin cannot be bound to a tenant");
      }
    } else {
      if (!user.tenantId || !user.tenant) {
        throw new AppError(403, "TENANT_MISSING", "User is not assigned to an active coaching center");
      }
      if (!user.tenant.isActive) {
        throw new AppError(403, "TENANT_INACTIVE", "This coaching center workspace is currently inactive");
      }
    }

    // Ensure token claims have not drifted from DB role/tenant
    if (decoded.role !== user.role || decoded.tenantId !== user.tenantId) {
      throw new AppError(401, "TOKEN_STALE", "Session permissions changed. Please sign in again.");
    }

    const authContext: AuthContext = {
      userId: user.id,
      role: user.role,
      tenantId: user.tenantId,
      email: user.email,
      name: user.name,
      teacherId:
        user.teacherProfile && user.teacherProfile.deletedAt === null
          ? user.teacherProfile.id
          : null,
      studentId:
        user.studentProfile && user.studentProfile.deletedAt === null
          ? user.studentProfile.id
          : null,
      tenant: user.tenant,
    };

    req.auth = authContext;
    next();
  } catch (error) {
    next(error);
  }
}

export function requirePlatformAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  if (!req.auth) {
    return next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
  }
  if (req.auth.role !== UserRole.SUPER_ADMIN || req.auth.tenantId !== null) {
    return next(
      new AppError(
        403,
        "FORBIDDEN",
        "Only platform Super Admin accounts can access this resource"
      )
    );
  }
  return next();
}

export function requireTenantContext(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  if (!req.auth) {
    return next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
  }
  if (req.auth.role === UserRole.SUPER_ADMIN || !req.auth.tenantId || !req.auth.tenant) {
    return next(
      new AppError(
        403,
        "TENANT_CONTEXT_REQUIRED",
        "This resource requires a coaching center tenant workspace account"
      )
    );
  }
  return next();
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        new AppError(
          403,
          "FORBIDDEN",
          "You do not have permission to perform this action"
        )
      );
    }
    return next();
  };
}
