import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { UserRole } from "../../generated/prisma/client.js";
import type { AuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";

export async function loginUser(email: string, password: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          isActive: true,
          subscriptionPlan: true,
          websiteConfig: true,
        },
      },
      teacherProfile: {
        select: { id: true, deletedAt: true },
      },
      studentProfile: {
        select: { id: true, deletedAt: true },
      },
      guardianLinks: {
        where: { student: { deletedAt: null } },
        orderBy: [{ isPrimary: "desc" }, { student: { studentCode: "asc" } }],
        select: {
          relationship: true,
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  if (!user.isActive) {
    throw new AppError(403, "ACCOUNT_INACTIVE", "Your account has been deactivated");
  }

  if (user.role === UserRole.SUPER_ADMIN) {
    if (user.tenantId !== null) {
      throw new AppError(403, "INVALID_TENANT_STATE", "Invalid Super Admin tenant configuration");
    }
  } else {
    if (!user.tenantId || !user.tenant) {
      throw new AppError(403, "TENANT_MISSING", "No coaching center assigned to this account");
    }
    if (!user.tenant.isActive) {
      throw new AppError(403, "TENANT_INACTIVE", "This coaching center workspace is currently inactive");
    }
  }

  const token = jwt.sign(
    {
      sub: user.id,
      role: user.role,
      tenantId: user.tenantId,
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"] }
  );

  await recordAuditLog({
    tenantId: user.tenantId,
    userId: user.id,
    action: "USER_LOGIN",
    entityType: "User",
    entityId: user.id,
    details: { role: user.role },
  });

  return {
    token,
    user: {
      id: user.id,
      tenantId: user.tenantId,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      teacherId:
        user.teacherProfile && user.teacherProfile.deletedAt === null
          ? user.teacherProfile.id
          : null,
      studentId:
        user.studentProfile && user.studentProfile.deletedAt === null
          ? user.studentProfile.id
          : null,
      linkedStudents: user.guardianLinks.map((l) => ({
        ...l.student,
        relationship: l.relationship,
      })),
      tenant: user.tenant
        ? {
            id: user.tenant.id,
            name: user.tenant.name,
            slug: user.tenant.slug,
            subscriptionPlan: user.tenant.subscriptionPlan,
            websiteConfig: user.tenant.websiteConfig,
          }
        : null,
    },
  };
}

export async function getCurrentUserProfile(auth: AuthContext) {
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: {
      id: true,
      tenantId: true,
      name: true,
      email: true,
      role: true,
      phone: true,
      avatarUrl: true,
      isActive: true,
      createdAt: true,
      tenant: {
        select: {
          id: true,
          name: true,
          slug: true,
          subscriptionPlan: true,
          isActive: true,
          websiteConfig: true,
        },
      },
      teacherProfile: {
        select: {
          id: true,
          employeeCode: true,
          qualification: true,
          subjects: true,
          deletedAt: true,
        },
      },
      studentProfile: {
        select: {
          id: true,
          studentCode: true,
          status: true,
          deletedAt: true,
        },
      },
      guardianLinks: {
        where: { student: { deletedAt: null } },
        orderBy: [{ isPrimary: "desc" }, { student: { studentCode: "asc" } }],
        select: {
          relationship: true,
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User profile not found");
  }

  return {
    id: user.id,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    isActive: user.isActive,
    createdAt: user.createdAt,
    tenant: user.tenant,
    teacherId:
      user.teacherProfile && user.teacherProfile.deletedAt === null
        ? user.teacherProfile.id
        : null,
    studentId:
      user.studentProfile && user.studentProfile.deletedAt === null
        ? user.studentProfile.id
        : null,
    linkedStudents: user.guardianLinks.map((l) => ({
      ...l.student,
      relationship: l.relationship,
    })),
  };
}

export async function changeUserPassword(
  auth: AuthContext,
  currentPassword: string,
  newPassword: string
) {
  if (currentPassword === newPassword) {
    throw new AppError(
      400,
      "SAME_PASSWORD",
      "New password must be different from current password"
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: { id: true, tenantId: true, passwordHash: true },
  });

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User not found");
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError(400, "INVALID_CURRENT_PASSWORD", "Current password is incorrect");
  }

  const nextHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: nextHash },
  });

  await recordAuditLog({
    tenantId: user.tenantId,
    userId: user.id,
    action: "PASSWORD_CHANGED",
    entityType: "User",
    entityId: user.id,
  });

  return { updated: true };
}
