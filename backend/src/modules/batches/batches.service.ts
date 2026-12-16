import { prisma } from "../../config/prisma.js";
import {
  BatchStatus,
  DayOfWeek,
  EnrollmentStatus,
  type Prisma,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { generateNextBatchCode } from "../../utils/codes.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import {
  assertBatchAccess,
  getAllowedBatchIdsForRole,
} from "../../utils/tenantScope.js";

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function timesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export async function listBatches(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    search?: string;
    courseId?: string;
    teacherId?: string;
    status?: BatchStatus;
  }
) {
  const allowedIds = await getAllowedBatchIdsForRole(auth);
  const where: Prisma.BatchWhereInput = {
    tenantId: auth.tenantId,
    deletedAt: null,
    ...(allowedIds !== null ? { id: { in: allowedIds } } : {}),
    ...(filters.courseId ? { courseId: filters.courseId } : {}),
    ...(filters.teacherId ? { teacherId: filters.teacherId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.search
      ? {
          OR: [
            { name: { contains: filters.search, mode: "insensitive" } },
            { code: { contains: filters.search, mode: "insensitive" } },
            { room: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [total, items] = await Promise.all([
    prisma.batch.count({ where }),
    prisma.batch.findMany({
      where,
      orderBy: { name: "asc" },
      skip,
      take: filters.limit,
      select: {
        id: true,
        code: true,
        name: true,
        scheduleDays: true,
        startTime: true,
        endTime: true,
        room: true,
        maxCapacity: true,
        startDate: true,
        status: true,
        course: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, fullName: true, employeeCode: true } },
        _count: {
          select: {
            studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
            classRoutines: true,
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

export async function getBatchDetails(
  auth: TenantAuthContext,
  batchId: string
) {
  await assertBatchAccess(auth, batchId);
  const canViewRoster = auth.role !== "STUDENT";

  const batch = await prisma.batch.findFirst({
    where: { id: batchId, tenantId: auth.tenantId, deletedAt: null },
    include: {
      course: { select: { id: true, name: true, code: true, monthlyFee: true } },
      teacher: {
        select: {
          id: true,
          fullName: true,
          employeeCode: true,
          ...(canViewRoster ? { phone: true } : {}),
        },
      },
      classRoutines: {
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
        include: {
          teacher: { select: { id: true, fullName: true } },
        },
      },
      ...(canViewRoster
        ? {
            studentBatches: {
              where: {
                status: EnrollmentStatus.ACTIVE,
                student: { deletedAt: null },
              },
              orderBy: { student: { studentCode: "asc" } },
              include: {
                student: {
                  select: {
                    id: true,
                    studentCode: true,
                    fullName: true,
                    phone: true,
                    guardianPhone: true,
                    status: true,
                  },
                },
              },
            },
          }
        : {}),
      _count: {
        select: {
          studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
        },
      },
    },
  });

  if (!batch) {
    throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
  }

  return {
    ...batch,
    studentBatches: canViewRoster
      ? ((batch as { studentBatches?: unknown[] }).studentBatches ?? [])
      : [],
  };
}

export async function createBatch(
  auth: TenantAuthContext,
  data: {
    code?: string;
    name: string;
    courseId: string;
    teacherId?: string | null;
    scheduleDays: string;
    startTime: string;
    endTime: string;
    room?: string | null;
    maxCapacity: number;
    startDate?: string;
    status: BatchStatus;
  }
) {
  return prisma.$transaction(async (tx) => {
    const course = await tx.course.findFirst({
      where: { id: data.courseId, tenantId: auth.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!course) {
      throw new AppError(400, "COURSE_NOT_FOUND", "Selected course is invalid");
    }

    if (data.teacherId) {
      const teacher = await tx.teacher.findFirst({
        where: { id: data.teacherId, tenantId: auth.tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!teacher) {
        throw new AppError(400, "TEACHER_NOT_FOUND", "Selected teacher is invalid");
      }
    }

    const code =
      data.code?.trim().toUpperCase() || (await generateNextBatchCode(tx, auth.tenantId));
    const now = new Date();
    const startDate = data.startDate
      ? toUtcDate(data.startDate)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const batch = await tx.batch.create({
      data: {
        tenantId: auth.tenantId,
        code,
        name: data.name,
        courseId: data.courseId,
        teacherId: data.teacherId ?? null,
        scheduleDays: data.scheduleDays,
        startTime: data.startTime,
        endTime: data.endTime,
        room: data.room ?? null,
        maxCapacity: data.maxCapacity,
        startDate,
        status: data.status,
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "BATCH_CREATED",
        entityType: "Batch",
        entityId: batch.id,
        details: { code: batch.code, name: batch.name },
      },
      tx
    );

    return batch;
  });
}

export async function updateBatch(
  auth: TenantAuthContext,
  batchId: string,
  data: {
    name?: string;
    courseId?: string;
    teacherId?: string | null;
    scheduleDays?: string;
    startTime?: string;
    endTime?: string;
    room?: string | null;
    maxCapacity?: number;
    startDate?: string;
    status?: BatchStatus;
  }
) {
  const existing = await prisma.batch.findFirst({
    where: { id: batchId, tenantId: auth.tenantId, deletedAt: null },
    include: {
      _count: {
        select: {
          studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
        },
      },
    },
  });
  if (!existing) {
    throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
  }

  const nextStart = data.startTime ?? existing.startTime;
  const nextEnd = data.endTime ?? existing.endTime;
  if (nextStart >= nextEnd) {
    throw new AppError(400, "INVALID_TIME_RANGE", "End time must be after start time");
  }

  if (
    data.maxCapacity !== undefined &&
    data.maxCapacity < existing._count.studentBatches
  ) {
    throw new AppError(
      400,
      "CAPACITY_BELOW_ENROLLED",
      `Capacity cannot be less than currently enrolled students (${existing._count.studentBatches})`
    );
  }

  if (data.courseId) {
    const course = await prisma.course.findFirst({
      where: { id: data.courseId, tenantId: auth.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!course) {
      throw new AppError(400, "COURSE_NOT_FOUND", "Selected course is invalid");
    }
  }

  if (data.teacherId) {
    const teacher = await prisma.teacher.findFirst({
      where: { id: data.teacherId, tenantId: auth.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!teacher) {
      throw new AppError(400, "TEACHER_NOT_FOUND", "Selected teacher is invalid");
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.batch.update({
      where: { id: batchId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.courseId !== undefined ? { courseId: data.courseId } : {}),
        ...(data.teacherId !== undefined ? { teacherId: data.teacherId } : {}),
        ...(data.scheduleDays !== undefined
          ? { scheduleDays: data.scheduleDays }
          : {}),
        ...(data.startTime !== undefined ? { startTime: data.startTime } : {}),
        ...(data.endTime !== undefined ? { endTime: data.endTime } : {}),
        ...(data.room !== undefined ? { room: data.room } : {}),
        ...(data.maxCapacity !== undefined
          ? { maxCapacity: data.maxCapacity }
          : {}),
        ...(data.startDate !== undefined
          ? { startDate: toUtcDate(data.startDate) }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "BATCH_UPDATED",
        entityType: "Batch",
        entityId: updated.id,
        details: { code: updated.code, status: updated.status },
      },
      tx
    );

    return updated;
  });
}

export async function replaceBatchRoutine(
  auth: TenantAuthContext,
  batchId: string,
  entries: Array<{
    dayOfWeek: DayOfWeek;
    startTime: string;
    endTime: string;
    subject: string;
    teacherId?: string | null;
    room?: string | null;
  }>
) {
  // Check intra-batch schedule overlap
  for (let i = 0; i < entries.length; i++) {
    const a = entries[i]!;
    for (let j = i + 1; j < entries.length; j++) {
      const b = entries[j]!;
      if (
        a.dayOfWeek === b.dayOfWeek &&
        timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)
      ) {
        throw new AppError(
          400,
          "ROUTINE_OVERLAP",
          `Overlapping routine slots on ${a.dayOfWeek} (${a.startTime}-${a.endTime} vs ${b.startTime}-${b.endTime})`
        );
      }
    }
  }

  return prisma.$transaction(async (tx) => {
    const batch = await tx.batch.findFirst({
      where: { id: batchId, tenantId: auth.tenantId, deletedAt: null },
      select: { id: true, code: true },
    });
    if (!batch) {
      throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
    }

    const teacherIds = Array.from(
      new Set(
        entries
          .map((e) => e.teacherId)
          .filter((id): id is string => Boolean(id))
      )
    );
    if (teacherIds.length > 0) {
      const validTeachers = await tx.teacher.count({
        where: { id: { in: teacherIds }, tenantId: auth.tenantId, deletedAt: null },
      });
      if (validTeachers !== teacherIds.length) {
        throw new AppError(
          400,
          "TEACHER_NOT_FOUND",
          "One or more routine teachers do not belong to this institution"
        );
      }

      // Check teacher schedule conflicts across other active batches
      const otherRoutines = await tx.classRoutine.findMany({
        where: {
          tenantId: auth.tenantId,
          batchId: { not: batchId },
          teacherId: { in: teacherIds },
          batch: { deletedAt: null, status: { in: ["ACTIVE", "UPCOMING"] } },
        },
        include: { batch: { select: { name: true } } },
      });

      for (const e of entries) {
        if (!e.teacherId) continue;
        const conflict = otherRoutines.find(
          (other) =>
            other.teacherId === e.teacherId &&
            other.dayOfWeek === e.dayOfWeek &&
            timesOverlap(e.startTime, e.endTime, other.startTime, other.endTime)
        );
        if (conflict) {
          throw new AppError(
            400,
            "TEACHER_SCHEDULE_CONFLICT",
            `Teacher has a schedule conflict on ${e.dayOfWeek} (${conflict.startTime}-${conflict.endTime}) in batch ${conflict.batch.name}`
          );
        }
      }
    }

    await tx.classRoutine.deleteMany({
      where: { tenantId: auth.tenantId, batchId },
    });

    if (entries.length > 0) {
      await tx.classRoutine.createMany({
        data: entries.map((e) => ({
          tenantId: auth.tenantId,
          batchId,
          teacherId: e.teacherId ?? null,
          dayOfWeek: e.dayOfWeek,
          startTime: e.startTime,
          endTime: e.endTime,
          subject: e.subject,
          room: e.room ?? null,
        })),
      });
    }

    const updatedRoutines = await tx.classRoutine.findMany({
      where: { tenantId: auth.tenantId, batchId },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      include: { teacher: { select: { id: true, fullName: true } } },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "BATCH_ROUTINE_UPDATED",
        entityType: "Batch",
        entityId: batchId,
        details: { code: batch.code, entriesCount: entries.length },
      },
      tx
    );

    return updatedRoutines;
  });
}

export async function assignStudentsToBatch(
  auth: TenantAuthContext,
  batchId: string,
  studentIds: string[]
) {
  const uniqueIds = Array.from(new Set(studentIds));

  return prisma.$transaction(async (tx) => {
    const batch = await tx.batch.findFirst({
      where: { id: batchId, tenantId: auth.tenantId, deletedAt: null },
      include: {
        _count: {
          select: {
            studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
          },
        },
      },
    });
    if (!batch) {
      throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
    }

    const validStudentsCount = await tx.student.count({
      where: { id: { in: uniqueIds }, tenantId: auth.tenantId, deletedAt: null },
    });
    if (validStudentsCount !== uniqueIds.length) {
      throw new AppError(400, "STUDENT_NOT_FOUND", "One or more students are invalid");
    }

    const existingActive = await tx.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        batchId,
        studentId: { in: uniqueIds },
        status: EnrollmentStatus.ACTIVE,
      },
      select: { studentId: true },
    });
    const alreadyActiveSet = new Set(existingActive.map((e) => e.studentId));
    const newlyAddedCount = uniqueIds.filter((id) => !alreadyActiveSet.has(id)).length;

    if (batch._count.studentBatches + newlyAddedCount > batch.maxCapacity) {
      throw new AppError(
        400,
        "BATCH_CAPACITY_EXCEEDED",
        `Enrolling ${newlyAddedCount} student(s) exceeds batch capacity (${batch.maxCapacity})`
      );
    }

    for (const studentId of uniqueIds) {
      await tx.studentBatch.upsert({
        where: {
          tenantId_studentId_batchId: {
            tenantId: auth.tenantId,
            studentId,
            batchId,
          },
        },
        update: { status: EnrollmentStatus.ACTIVE },
        create: {
          tenantId: auth.tenantId,
          studentId,
          batchId,
          status: EnrollmentStatus.ACTIVE,
        },
      });
    }

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "BATCH_STUDENTS_ASSIGNED",
        entityType: "Batch",
        entityId: batchId,
        details: { assignedCount: newlyAddedCount },
      },
      tx
    );

    return { assignedCount: newlyAddedCount, totalRequested: uniqueIds.length };
  });
}

export async function archiveBatch(
  auth: TenantAuthContext,
  batchId: string
) {
  const existing = await prisma.batch.findFirst({
    where: { id: batchId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true, code: true },
  });
  if (!existing) {
    throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
  }

  await prisma.$transaction(async (tx) => {
    await tx.batch.update({
      where: { id: batchId },
      data: { deletedAt: new Date(), status: BatchStatus.ARCHIVED },
    });
    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "BATCH_ARCHIVED",
        entityType: "Batch",
        entityId: batchId,
        details: { code: existing.code },
      },
      tx
    );
  });

  return { archived: true };
}
