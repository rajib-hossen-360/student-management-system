import { prisma } from "../../config/prisma.js";
import {
  EnrollmentStatus,
  TeacherStatus,
  UserRole,
  type Prisma,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { generateNextEmployeeCode } from "../../utils/codes.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

export async function listTeachers(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    search?: string;
    status?: TeacherStatus;
  }
) {
  const where: Prisma.TeacherWhereInput = {
    tenantId: auth.tenantId,
    deletedAt: null,
    ...(auth.role === UserRole.TEACHER
      ? { id: auth.teacherId ?? "__none__" }
      : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search
      ? {
          OR: [
            { fullName: { contains: filters.search, mode: "insensitive" } },
            { employeeCode: { contains: filters.search, mode: "insensitive" } },
            { phone: { contains: filters.search, mode: "insensitive" } },
            { qualification: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [total, items] = await Promise.all([
    prisma.teacher.count({ where }),
    prisma.teacher.findMany({
      where,
      orderBy: { employeeCode: "asc" },
      skip,
      take: filters.limit,
      select: {
        id: true,
        employeeCode: true,
        fullName: true,
        phone: true,
        email: true,
        qualification: true,
        subjects: true,
        bio: true,
        joinDate: true,
        status: true,
        batches: {
          where: { deletedAt: null },
          select: {
            id: true,
            code: true,
            name: true,
            course: { select: { name: true } },
            _count: {
              select: {
                studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
              },
            },
          },
        },
      },
    }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

export async function getTeacherProfile(
  auth: TenantAuthContext,
  teacherId: string
) {
  if (auth.role === UserRole.TEACHER && auth.teacherId !== teacherId) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Teachers may only view their own profile"
    );
  }

  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId, tenantId: auth.tenantId, deletedAt: null },
    include: {
      batches: {
        where: { deletedAt: null },
        include: {
          course: { select: { id: true, name: true, code: true } },
          _count: {
            select: {
              studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
            },
          },
        },
      },
      classRoutines: {
        where: { batch: { deletedAt: null } },
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
        include: {
          batch: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });

  if (!teacher) {
    throw new AppError(404, "TEACHER_NOT_FOUND", "Teacher not found");
  }

  return teacher;
}

export async function createTeacher(
  auth: TenantAuthContext,
  data: {
    employeeCode?: string;
    fullName: string;
    phone: string;
    email?: string | null;
    qualification: string;
    subjects: string[];
    bio?: string | null;
    joinDate?: string;
    status: TeacherStatus;
    assignedBatchIds: string[];
  }
) {
  const uniqueBatchIds = Array.from(new Set(data.assignedBatchIds));

  return prisma.$transaction(async (tx) => {
    if (uniqueBatchIds.length > 0) {
      const batchCount = await tx.batch.count({
        where: {
          id: { in: uniqueBatchIds },
          tenantId: auth.tenantId,
          deletedAt: null,
        },
      });
      if (batchCount !== uniqueBatchIds.length) {
        throw new AppError(400, "BATCH_NOT_FOUND", "One or more selected batches are invalid");
      }
    }

    const employeeCode =
      data.employeeCode?.trim() || (await generateNextEmployeeCode(tx, auth.tenantId));

    const now = new Date();
    const joinDate = data.joinDate
      ? toUtcDate(data.joinDate)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const teacher = await tx.teacher.create({
      data: {
        tenantId: auth.tenantId,
        employeeCode,
        fullName: data.fullName,
        phone: data.phone,
        email: data.email ?? null,
        qualification: data.qualification,
        subjects: data.subjects,
        bio: data.bio ?? null,
        joinDate,
        status: data.status,
      },
    });

    if (uniqueBatchIds.length > 0) {
      await tx.batch.updateMany({
        where: { id: { in: uniqueBatchIds }, tenantId: auth.tenantId },
        data: { teacherId: teacher.id },
      });
    }

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "TEACHER_CREATED",
        entityType: "Teacher",
        entityId: teacher.id,
        details: {
          employeeCode: teacher.employeeCode,
          fullName: teacher.fullName,
        },
      },
      tx
    );

    return teacher;
  });
}

export async function updateTeacher(
  auth: TenantAuthContext,
  teacherId: string,
  data: {
    fullName?: string;
    phone?: string;
    email?: string | null;
    qualification?: string;
    subjects?: string[];
    bio?: string | null;
    joinDate?: string;
    status?: TeacherStatus;
    assignedBatchIds?: string[];
  }
) {
  const existing = await prisma.teacher.findFirst({
    where: { id: teacherId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, "TEACHER_NOT_FOUND", "Teacher not found");
  }

  return prisma.$transaction(async (tx) => {
    if (data.assignedBatchIds !== undefined) {
      const uniqueBatchIds = Array.from(new Set(data.assignedBatchIds));
      if (uniqueBatchIds.length > 0) {
        const count = await tx.batch.count({
          where: {
            id: { in: uniqueBatchIds },
            tenantId: auth.tenantId,
            deletedAt: null,
          },
        });
        if (count !== uniqueBatchIds.length) {
          throw new AppError(400, "BATCH_NOT_FOUND", "One or more selected batches are invalid");
        }
      }
      // Clear previous primary assignments for this teacher, then assign selected
      await tx.batch.updateMany({
        where: { tenantId: auth.tenantId, teacherId },
        data: { teacherId: null },
      });
      if (uniqueBatchIds.length > 0) {
        await tx.batch.updateMany({
          where: { id: { in: uniqueBatchIds }, tenantId: auth.tenantId },
          data: { teacherId },
        });
      }
    }

    const updated = await tx.teacher.update({
      where: { id: teacherId },
      data: {
        ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.qualification !== undefined
          ? { qualification: data.qualification }
          : {}),
        ...(data.subjects !== undefined ? { subjects: data.subjects } : {}),
        ...(data.bio !== undefined ? { bio: data.bio } : {}),
        ...(data.joinDate !== undefined
          ? { joinDate: toUtcDate(data.joinDate) }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "TEACHER_UPDATED",
        entityType: "Teacher",
        entityId: updated.id,
        details: { employeeCode: updated.employeeCode, status: updated.status },
      },
      tx
    );

    return updated;
  });
}

export async function archiveTeacher(
  auth: TenantAuthContext,
  teacherId: string
) {
  const existing = await prisma.teacher.findFirst({
    where: { id: teacherId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true, employeeCode: true },
  });
  if (!existing) {
    throw new AppError(404, "TEACHER_NOT_FOUND", "Teacher not found");
  }

  await prisma.$transaction(async (tx) => {
    await tx.teacher.update({
      where: { id: teacherId },
      data: {
        deletedAt: new Date(),
        status: TeacherStatus.INACTIVE,
      },
    });
    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "TEACHER_ARCHIVED",
        entityType: "Teacher",
        entityId: teacherId,
        details: { employeeCode: existing.employeeCode },
      },
      tx
    );
  });

  return { archived: true };
}
