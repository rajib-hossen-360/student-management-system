import { prisma } from "../../config/prisma.js";
import {
  AttendanceStatus,
  EnrollmentStatus,
  StudentStatus,
  UserRole,
  type Prisma,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { generateNextStudentCode } from "../../utils/codes.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import {
  assertStudentAccess,
  getAllowedStudentIdsForRole,
} from "../../utils/tenantScope.js";

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

export async function listStudents(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    search?: string;
    courseId?: string;
    batchId?: string;
    status?: StudentStatus;
  }
) {
  const allowedIds = await getAllowedStudentIdsForRole(auth);
  const where: Prisma.StudentWhereInput = {
    tenantId: auth.tenantId,
    deletedAt: null,
    ...(allowedIds !== null ? { id: { in: allowedIds } } : {}),
    ...(filters.courseId ? { primaryCourseId: filters.courseId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.batchId
      ? {
          studentBatches: {
            some: {
              tenantId: auth.tenantId,
              batchId: filters.batchId,
              status: EnrollmentStatus.ACTIVE,
            },
          },
        }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { fullName: { contains: filters.search, mode: "insensitive" } },
            { studentCode: { contains: filters.search, mode: "insensitive" } },
            { phone: { contains: filters.search, mode: "insensitive" } },
            { guardianName: { contains: filters.search, mode: "insensitive" } },
            { guardianPhone: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [total, items] = await Promise.all([
    prisma.student.count({ where }),
    prisma.student.findMany({
      where,
      orderBy: { studentCode: "asc" },
      skip,
      take: filters.limit,
      select: {
        id: true,
        studentCode: true,
        fullName: true,
        phone: true,
        email: true,
        avatarUrl: true,
        address: true,
        gender: true,
        guardianName: true,
        guardianPhone: true,
        guardianRelation: true,
        status: true,
        admissionDate: true,
        primaryCourse: {
          select: { id: true, name: true, code: true, monthlyFee: true },
        },
        studentBatches: {
          where: { status: EnrollmentStatus.ACTIVE, batch: { deletedAt: null } },
          select: {
            id: true,
            status: true,
            batch: { select: { id: true, name: true, code: true } },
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

export async function getStudentProfile(
  auth: TenantAuthContext,
  studentId: string
) {
  await assertStudentAccess(auth, studentId);
  const canViewFees = auth.role !== UserRole.TEACHER;

  const [student, attendances, feeRecords, examResults] = await Promise.all([
    prisma.student.findFirst({
      where: { id: studentId, tenantId: auth.tenantId, deletedAt: null },
      include: {
        primaryCourse: {
          select: { id: true, name: true, code: true, monthlyFee: true },
        },
        studentBatches: {
          where: { batch: { deletedAt: null } },
          orderBy: { enrolledAt: "desc" },
          include: {
            batch: {
              select: {
                id: true,
                name: true,
                code: true,
                scheduleDays: true,
                startTime: true,
                endTime: true,
                room: true,
                course: { select: { id: true, name: true, code: true } },
                teacher: { select: { id: true, fullName: true } },
              },
            },
          },
        },
        guardianLinks: {
          include: {
            guardianUser: {
              select: { id: true, name: true, email: true, phone: true },
            },
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: { tenantId: auth.tenantId, studentId },
      orderBy: { date: "desc" },
      include: {
        batch: { select: { id: true, name: true, code: true } },
      },
    }),
    canViewFees
      ? prisma.feeRecord.findMany({
          where: { tenantId: auth.tenantId, studentId },
          orderBy: [{ billingYear: "desc" }, { billingMonth: "desc" }],
          include: {
            course: { select: { id: true, name: true, code: true } },
          },
        })
      : Promise.resolve([]),
    prisma.examResult.findMany({
      where: {
        tenantId: auth.tenantId,
        studentId,
        examination: {
          deletedAt: null,
          ...(auth.role === UserRole.STUDENT || auth.role === UserRole.GUARDIAN
            ? { status: "PUBLISHED" }
            : {}),
        },
      },
      orderBy: { examination: { examDate: "desc" } },
      take: 10,
      include: {
        examination: {
          select: {
            id: true,
            title: true,
            subject: true,
            examType: true,
            examDate: true,
            totalMarks: true,
            passMarks: true,
            status: true,
          },
        },
      },
    }),
  ]);

  if (!student) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found");
  }

  let present = 0;
  let absent = 0;
  let late = 0;
  for (const a of attendances) {
    if (a.status === AttendanceStatus.PRESENT) present += 1;
    else if (a.status === AttendanceStatus.ABSENT) absent += 1;
    else if (a.status === AttendanceStatus.LATE) late += 1;
  }
  const attTotal = attendances.length;
  const attRate =
    attTotal > 0 ? Number((((present + late) / attTotal) * 100).toFixed(1)) : 0;

  let totalBilled = 0;
  let totalPaid = 0;
  let totalDue = 0;
  for (const f of feeRecords) {
    const net = Math.max(0, Number(f.amountDue) - Number(f.discountAmount));
    const paid = Number(f.amountPaid);
    totalBilled += net;
    totalPaid += paid;
    totalDue += Math.max(0, net - paid);
  }

  return {
    ...student,
    attendanceSummary: {
      present,
      absent,
      late,
      total: attTotal,
      rate: attRate,
      recentRecords: attendances.slice(0, 12),
    },
    feeSummary: canViewFees
      ? {
          totalBilled: Number(totalBilled.toFixed(2)),
          totalPaid: Number(totalPaid.toFixed(2)),
          totalDue: Number(totalDue.toFixed(2)),
          records: feeRecords.map((f) => ({
            ...f,
            amountDue: Number(f.amountDue),
            discountAmount: Number(f.discountAmount),
            amountPaid: Number(f.amountPaid),
          })),
        }
      : null,
    examinationPlaceholder: {
      recordedResultsCount: examResults.length,
      note:
        examResults.length > 0
          ? `${examResults.length} examination result(s) recorded.`
          : "No published examination results recorded yet.",
    },
    recentExamResults: examResults.map((r) => ({
      id: r.id,
      examinationId: r.examinationId,
      title: r.examination.title,
      subject: r.examination.subject,
      examType: r.examination.examType,
      examDate: r.examination.examDate,
      marksObtained: Number(r.marksObtained),
      totalMarks: Number(r.examination.totalMarks),
      percentage: Number(r.percentage),
      grade: r.grade,
      isPassed: r.isPassed,
      rank: r.rank,
      status: r.examination.status,
    })),
  };
}

export async function createStudent(
  auth: TenantAuthContext,
  data: {
    studentCode?: string;
    fullName: string;
    phone: string;
    email?: string | null;
    avatarUrl?: string | null;
    address?: string | null;
    dateOfBirth?: string | null;
    gender?: "MALE" | "FEMALE" | "OTHER" | null;
    guardianName: string;
    guardianPhone: string;
    guardianRelation: string;
    admissionDate?: string;
    primaryCourseId: string;
    status: StudentStatus;
    batchIds: string[];
    guardianUserId?: string | null;
  }
) {
  const uniqueBatchIds = Array.from(new Set(data.batchIds));

  const created = await prisma.$transaction(async (tx) => {
    const course = await tx.course.findFirst({
      where: {
        id: data.primaryCourseId,
        tenantId: auth.tenantId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!course) {
      throw new AppError(400, "COURSE_NOT_FOUND", "Selected course does not exist");
    }

    if (uniqueBatchIds.length > 0) {
      const batches = await tx.batch.findMany({
        where: {
          id: { in: uniqueBatchIds },
          tenantId: auth.tenantId,
          deletedAt: null,
        },
        include: {
          _count: {
            select: {
              studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
            },
          },
        },
      });
      if (batches.length !== uniqueBatchIds.length) {
        throw new AppError(400, "BATCH_NOT_FOUND", "One or more selected batches are invalid");
      }
      for (const b of batches) {
        if (b._count.studentBatches >= b.maxCapacity) {
          throw new AppError(
            400,
            "BATCH_CAPACITY_FULL",
            `Batch ${b.name} has reached maximum capacity (${b.maxCapacity})`
          );
        }
      }
    }

    if (data.guardianUserId) {
      const guardian = await tx.user.findFirst({
        where: {
          id: data.guardianUserId,
          tenantId: auth.tenantId,
          role: UserRole.GUARDIAN,
          isActive: true,
        },
        select: { id: true },
      });
      if (!guardian) {
        throw new AppError(400, "GUARDIAN_NOT_FOUND", "Selected guardian account is invalid");
      }
    }

    const studentCode =
      data.studentCode?.trim() || (await generateNextStudentCode(tx, auth.tenantId));

    const now = new Date();
    const admissionDate = data.admissionDate
      ? toUtcDate(data.admissionDate)
      : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const student = await tx.student.create({
      data: {
        tenantId: auth.tenantId,
        studentCode,
        fullName: data.fullName,
        phone: data.phone,
        email: data.email ?? null,
        avatarUrl: data.avatarUrl ?? null,
        address: data.address ?? null,
        dateOfBirth: data.dateOfBirth ? toUtcDate(data.dateOfBirth) : null,
        gender: data.gender ?? null,
        guardianName: data.guardianName,
        guardianPhone: data.guardianPhone,
        guardianRelation: data.guardianRelation,
        admissionDate,
        primaryCourseId: data.primaryCourseId,
        status: data.status,
      },
    });

    if (uniqueBatchIds.length > 0) {
      await tx.studentBatch.createMany({
        data: uniqueBatchIds.map((batchId) => ({
          tenantId: auth.tenantId,
          studentId: student.id,
          batchId,
          enrolledAt: admissionDate,
          status: EnrollmentStatus.ACTIVE,
        })),
      });
    }

    if (data.guardianUserId) {
      await tx.guardianStudent.create({
        data: {
          tenantId: auth.tenantId,
          guardianUserId: data.guardianUserId,
          studentId: student.id,
          relationship: data.guardianRelation,
          isPrimary: true,
        },
      });
    }

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "STUDENT_CREATED",
        entityType: "Student",
        entityId: student.id,
        details: { studentCode: student.studentCode, fullName: student.fullName },
      },
      tx
    );

    return student;
  });

  return created;
}

export async function updateStudent(
  auth: TenantAuthContext,
  studentId: string,
  data: {
    fullName?: string;
    phone?: string;
    email?: string | null;
    avatarUrl?: string | null;
    address?: string | null;
    dateOfBirth?: string | null;
    gender?: "MALE" | "FEMALE" | "OTHER" | null;
    guardianName?: string;
    guardianPhone?: string;
    guardianRelation?: string;
    admissionDate?: string;
    primaryCourseId?: string;
    status?: StudentStatus;
  }
) {
  const existing = await prisma.student.findFirst({
    where: { id: studentId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true },
  });
  if (!existing) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found");
  }

  if (data.primaryCourseId) {
    const course = await prisma.course.findFirst({
      where: {
        id: data.primaryCourseId,
        tenantId: auth.tenantId,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (!course) {
      throw new AppError(400, "COURSE_NOT_FOUND", "Selected course does not exist");
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const student = await tx.student.update({
      where: { id: studentId },
      data: {
        ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
        ...(data.address !== undefined ? { address: data.address } : {}),
        ...(data.dateOfBirth !== undefined
          ? { dateOfBirth: data.dateOfBirth ? toUtcDate(data.dateOfBirth) : null }
          : {}),
        ...(data.gender !== undefined ? { gender: data.gender } : {}),
        ...(data.guardianName !== undefined ? { guardianName: data.guardianName } : {}),
        ...(data.guardianPhone !== undefined ? { guardianPhone: data.guardianPhone } : {}),
        ...(data.guardianRelation !== undefined
          ? { guardianRelation: data.guardianRelation }
          : {}),
        ...(data.admissionDate !== undefined
          ? { admissionDate: toUtcDate(data.admissionDate) }
          : {}),
        ...(data.primaryCourseId !== undefined
          ? { primaryCourseId: data.primaryCourseId }
          : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "STUDENT_UPDATED",
        entityType: "Student",
        entityId: student.id,
        details: { studentCode: student.studentCode, status: student.status },
      },
      tx
    );

    return student;
  });

  return updated;
}

export async function enrollStudentInBatch(
  auth: TenantAuthContext,
  studentId: string,
  data: { batchId: string; notes?: string | null }
) {
  return prisma.$transaction(async (tx) => {
    const [student, batch] = await Promise.all([
      tx.student.findFirst({
        where: { id: studentId, tenantId: auth.tenantId, deletedAt: null },
        select: { id: true },
      }),
      tx.batch.findFirst({
        where: { id: data.batchId, tenantId: auth.tenantId, deletedAt: null },
        include: {
          _count: {
            select: {
              studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
            },
          },
        },
      }),
    ]);

    if (!student) {
      throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found");
    }
    if (!batch) {
      throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
    }

    const existing = await tx.studentBatch.findUnique({
      where: {
        tenantId_studentId_batchId: {
          tenantId: auth.tenantId,
          studentId,
          batchId: data.batchId,
        },
      },
    });

    if (
      (!existing || existing.status !== EnrollmentStatus.ACTIVE) &&
      batch._count.studentBatches >= batch.maxCapacity
    ) {
      throw new AppError(
        400,
        "BATCH_CAPACITY_FULL",
        `Batch ${batch.name} is at full capacity (${batch.maxCapacity})`
      );
    }

    const enrollment = await tx.studentBatch.upsert({
      where: {
        tenantId_studentId_batchId: {
          tenantId: auth.tenantId,
          studentId,
          batchId: data.batchId,
        },
      },
      update: {
        status: EnrollmentStatus.ACTIVE,
        notes: data.notes ?? null,
      },
      create: {
        tenantId: auth.tenantId,
        studentId,
        batchId: data.batchId,
        status: EnrollmentStatus.ACTIVE,
        notes: data.notes ?? null,
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "STUDENT_BATCH_ENROLLED",
        entityType: "StudentBatch",
        entityId: enrollment.id,
        details: { studentId, batchId: data.batchId },
      },
      tx
    );

    return enrollment;
  });
}

export async function updateStudentBatchEnrollment(
  auth: TenantAuthContext,
  studentId: string,
  batchId: string,
  data: { status: EnrollmentStatus; notes?: string | null }
) {
  const existing = await prisma.studentBatch.findUnique({
    where: {
      tenantId_studentId_batchId: {
        tenantId: auth.tenantId,
        studentId,
        batchId,
      },
    },
  });
  if (!existing) {
    throw new AppError(404, "ENROLLMENT_NOT_FOUND", "Batch enrollment not found");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.studentBatch.update({
      where: { id: existing.id },
      data: {
        status: data.status,
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "STUDENT_BATCH_UPDATED",
        entityType: "StudentBatch",
        entityId: updated.id,
        details: { studentId, batchId, status: data.status },
      },
      tx
    );

    return updated;
  });
}

export async function linkGuardianToStudent(
  auth: TenantAuthContext,
  studentId: string,
  data: { guardianUserId: string; relationship: string; isPrimary: boolean }
) {
  const [student, guardian] = await Promise.all([
    prisma.student.findFirst({
      where: { id: studentId, tenantId: auth.tenantId, deletedAt: null },
      select: { id: true },
    }),
    prisma.user.findFirst({
      where: {
        id: data.guardianUserId,
        tenantId: auth.tenantId,
        role: UserRole.GUARDIAN,
        isActive: true,
      },
      select: { id: true, name: true },
    }),
  ]);

  if (!student) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found");
  }
  if (!guardian) {
    throw new AppError(404, "GUARDIAN_NOT_FOUND", "Guardian user account not found");
  }

  return prisma.$transaction(async (tx) => {
    const link = await tx.guardianStudent.upsert({
      where: {
        tenantId_guardianUserId_studentId: {
          tenantId: auth.tenantId,
          guardianUserId: data.guardianUserId,
          studentId,
        },
      },
      update: {
        relationship: data.relationship,
        isPrimary: data.isPrimary,
      },
      create: {
        tenantId: auth.tenantId,
        guardianUserId: data.guardianUserId,
        studentId,
        relationship: data.relationship,
        isPrimary: data.isPrimary,
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "GUARDIAN_LINKED",
        entityType: "GuardianStudent",
        entityId: link.id,
        details: { studentId, guardianUserId: data.guardianUserId },
      },
      tx
    );

    return link;
  });
}

export async function unlinkGuardianFromStudent(
  auth: TenantAuthContext,
  studentId: string,
  guardianUserId: string
) {
  const existing = await prisma.guardianStudent.findUnique({
    where: {
      tenantId_guardianUserId_studentId: {
        tenantId: auth.tenantId,
        guardianUserId,
        studentId,
      },
    },
  });
  if (!existing) {
    throw new AppError(404, "GUARDIAN_LINK_NOT_FOUND", "Guardian link not found");
  }

  await prisma.$transaction(async (tx) => {
    await tx.guardianStudent.delete({ where: { id: existing.id } });
    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "GUARDIAN_UNLINKED",
        entityType: "GuardianStudent",
        entityId: existing.id,
        details: { studentId, guardianUserId },
      },
      tx
    );
  });

  return { removed: true };
}

export async function archiveStudent(
  auth: TenantAuthContext,
  studentId: string
) {
  const existing = await prisma.student.findFirst({
    where: { id: studentId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true, studentCode: true },
  });
  if (!existing) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found");
  }

  await prisma.$transaction(async (tx) => {
    await tx.student.update({
      where: { id: studentId },
      data: {
        deletedAt: new Date(),
        status: StudentStatus.INACTIVE,
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "STUDENT_ARCHIVED",
        entityType: "Student",
        entityId: studentId,
        details: { studentCode: existing.studentCode },
      },
      tx
    );
  });

  return { archived: true };
}

export async function listGuardianOptions(auth: TenantAuthContext) {
  return prisma.user.findMany({
    where: {
      tenantId: auth.tenantId,
      role: UserRole.GUARDIAN,
      isActive: true,
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true, phone: true },
  });
}
