import { prisma } from "../../config/prisma.js";
import { EnrollmentStatus, type Prisma } from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";

export async function listCourses(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    search?: string;
    category?: string;
    status: "all" | "active" | "inactive";
  }
) {
  const where: Prisma.CourseWhereInput = {
    tenantId: auth.tenantId,
    deletedAt: null,
    ...(filters.status === "active" ? { isActive: true } : {}),
    ...(filters.status === "inactive" ? { isActive: false } : {}),
    ...(filters.category
      ? { category: { contains: filters.category, mode: "insensitive" } }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { name: { contains: filters.search, mode: "insensitive" } },
            { code: { contains: filters.search, mode: "insensitive" } },
            { category: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [total, items] = await Promise.all([
    prisma.course.count({ where }),
    prisma.course.findMany({
      where,
      orderBy: { name: "asc" },
      skip,
      take: filters.limit,
      include: {
        _count: {
          select: {
            batches: { where: { deletedAt: null } },
            primaryStudents: { where: { deletedAt: null } },
          },
        },
      },
    }),
  ]);

  return {
    items: items.map((c) => ({
      ...c,
      monthlyFee: Number(c.monthlyFee),
      admissionFee: Number(c.admissionFee),
    })),
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

export async function getCourseDetails(
  auth: TenantAuthContext,
  courseId: string
) {
  const course = await prisma.course.findFirst({
    where: { id: courseId, tenantId: auth.tenantId, deletedAt: null },
    include: {
      batches: {
        where: { deletedAt: null },
        orderBy: { name: "asc" },
        include: {
          teacher: { select: { id: true, fullName: true } },
          _count: {
            select: {
              studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
            },
          },
        },
      },
      primaryStudents: {
        where: { deletedAt: null },
        orderBy: { studentCode: "asc" },
        take: 25,
        select: {
          id: true,
          studentCode: true,
          fullName: true,
          phone: true,
          status: true,
        },
      },
    },
  });

  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found");
  }

  return {
    ...course,
    monthlyFee: Number(course.monthlyFee),
    admissionFee: Number(course.admissionFee),
  };
}

export async function createCourse(
  auth: TenantAuthContext,
  data: {
    code: string;
    name: string;
    category: string;
    description?: string | null;
    durationMonths: number;
    monthlyFee: number;
    admissionFee: number;
    isActive: boolean;
  }
) {
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.create({
      data: {
        tenantId: auth.tenantId,
        code: data.code.toUpperCase(),
        name: data.name,
        category: data.category,
        description: data.description ?? null,
        durationMonths: data.durationMonths,
        monthlyFee: data.monthlyFee,
        admissionFee: data.admissionFee,
        isActive: data.isActive,
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "COURSE_CREATED",
        entityType: "Course",
        entityId: course.id,
        details: { code: course.code, name: course.name },
      },
      tx
    );

    return {
      ...course,
      monthlyFee: Number(course.monthlyFee),
      admissionFee: Number(course.admissionFee),
    };
  });
}

export async function updateCourse(
  auth: TenantAuthContext,
  courseId: string,
  data: {
    code?: string;
    name?: string;
    category?: string;
    description?: string | null;
    durationMonths?: number;
    monthlyFee?: number;
    admissionFee?: number;
    isActive?: boolean;
  }
) {
  const existing = await prisma.course.findFirst({
    where: { id: courseId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.course.update({
      where: { id: courseId },
      data: {
        ...(data.code !== undefined ? { code: data.code.toUpperCase() } : {}),
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.durationMonths !== undefined
          ? { durationMonths: data.durationMonths }
          : {}),
        ...(data.monthlyFee !== undefined ? { monthlyFee: data.monthlyFee } : {}),
        ...(data.admissionFee !== undefined
          ? { admissionFee: data.admissionFee }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "COURSE_UPDATED",
        entityType: "Course",
        entityId: updated.id,
        details: { code: updated.code, isActive: updated.isActive },
      },
      tx
    );

    return {
      ...updated,
      monthlyFee: Number(updated.monthlyFee),
      admissionFee: Number(updated.admissionFee),
    };
  });
}

export async function archiveCourse(
  auth: TenantAuthContext,
  courseId: string
) {
  const existing = await prisma.course.findFirst({
    where: { id: courseId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true, code: true },
  });
  if (!existing) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found");
  }

  const activeBatches = await prisma.batch.count({
    where: {
      tenantId: auth.tenantId,
      courseId,
      deletedAt: null,
      status: { in: ["ACTIVE", "UPCOMING"] },
    },
  });
  if (activeBatches > 0) {
    throw new AppError(
      400,
      "COURSE_HAS_ACTIVE_BATCHES",
      "Archive or complete associated active batches before archiving this course"
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.course.update({
      where: { id: courseId },
      data: { deletedAt: new Date(), isActive: false },
    });
    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "COURSE_ARCHIVED",
        entityType: "Course",
        entityId: courseId,
        details: { code: existing.code },
      },
      tx
    );
  });

  return { archived: true };
}
