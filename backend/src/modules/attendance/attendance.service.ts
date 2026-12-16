import { prisma } from "../../config/prisma.js";
import {
  AttendanceStatus,
  EnrollmentStatus,
  UserRole,
  type Prisma,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import {
  assertBatchAccess,
  getAllowedBatchIdsForRole,
  getAllowedStudentIdsForRole,
  getTeacherAssignedBatchIds,
} from "../../utils/tenantScope.js";

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

export async function getAttendanceSheet(
  auth: TenantAuthContext,
  batchId: string,
  dateStr: string
) {
  await assertBatchAccess(auth, batchId);
  const date = toUtcDate(dateStr);

  const [batch, enrollments, existing] = await Promise.all([
    prisma.batch.findFirst({
      where: { id: batchId, tenantId: auth.tenantId, deletedAt: null },
      select: {
        id: true,
        code: true,
        name: true,
        scheduleDays: true,
        startTime: true,
        endTime: true,
        course: { select: { name: true } },
      },
    }),
    prisma.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        batchId,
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
            status: true,
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: { tenantId: auth.tenantId, batchId, date },
      select: {
        id: true,
        studentId: true,
        status: true,
        remarks: true,
        updatedAt: true,
      },
    }),
  ]);

  if (!batch) {
    throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
  }

  const byStudent = new Map(existing.map((a) => [a.studentId, a]));

  const rows = enrollments.map((enr) => {
    const rec = byStudent.get(enr.studentId);
    return {
      studentId: enr.student.id,
      studentCode: enr.student.studentCode,
      fullName: enr.student.fullName,
      phone: enr.student.phone,
      studentStatus: enr.student.status,
      attendanceId: rec?.id ?? null,
      status: rec?.status ?? null,
      remarks: rec?.remarks ?? "",
      updatedAt: rec?.updatedAt ?? null,
    };
  });

  const presentCount = rows.filter((r) => r.status === AttendanceStatus.PRESENT).length;
  const absentCount = rows.filter((r) => r.status === AttendanceStatus.ABSENT).length;
  const lateCount = rows.filter((r) => r.status === AttendanceStatus.LATE).length;

  return {
    batch,
    date: dateStr,
    summary: {
      enrolledCount: rows.length,
      markedCount: existing.length,
      present: presentCount,
      absent: absentCount,
      late: lateCount,
    },
    rows,
  };
}

export async function recordBulkAttendance(
  auth: TenantAuthContext,
  input: {
    batchId: string;
    date: string;
    mode: "upsert" | "create_only";
    records: Array<{
      studentId: string;
      status: AttendanceStatus;
      remarks?: string | null;
    }>;
  }
) {
  const date = toUtcDate(input.date);

  const seenIds = new Set<string>();
  for (const r of input.records) {
    if (seenIds.has(r.studentId)) {
      throw new AppError(
        400,
        "DUPLICATE_ATTENDANCE_IN_PAYLOAD",
        "Duplicate student entries found in attendance submission"
      );
    }
    seenIds.add(r.studentId);
  }

  const batch = await prisma.batch.findFirst({
    where: { id: input.batchId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true, code: true, name: true },
  });
  if (!batch) {
    throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
  }

  if (auth.role === UserRole.TEACHER) {
    const assignedIds = auth.teacherId
      ? await getTeacherAssignedBatchIds(auth.tenantId, auth.teacherId)
      : [];
    if (!assignedIds.includes(input.batchId)) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Teachers can only mark attendance for their assigned batches"
      );
    }
  }

  const studentIds = Array.from(seenIds);

  return prisma.$transaction(async (tx) => {
    const enrolled = await tx.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        batchId: input.batchId,
        studentId: { in: studentIds },
        status: EnrollmentStatus.ACTIVE,
        student: { deletedAt: null },
      },
      select: { studentId: true },
    });

    const enrolledSet = new Set(enrolled.map((e) => e.studentId));
    const unenrolled = studentIds.filter((id) => !enrolledSet.has(id));
    if (unenrolled.length > 0) {
      throw new AppError(
        400,
        "STUDENT_NOT_ENROLLED",
        "One or more students are not actively enrolled in the selected batch",
        { unenrolledStudentIds: unenrolled }
      );
    }

    if (input.mode === "create_only") {
      const existingCount = await tx.attendance.count({
        where: {
          tenantId: auth.tenantId,
          batchId: input.batchId,
          date,
          studentId: { in: studentIds },
        },
      });
      if (existingCount > 0) {
        throw new AppError(
          409,
          "DUPLICATE_ATTENDANCE",
          `Attendance for ${batch.name} on ${input.date} has already been recorded`
        );
      }
    }

    let present = 0;
    let absent = 0;
    let late = 0;

    for (const r of input.records) {
      if (r.status === AttendanceStatus.PRESENT) present += 1;
      else if (r.status === AttendanceStatus.ABSENT) absent += 1;
      else if (r.status === AttendanceStatus.LATE) late += 1;

      await tx.attendance.upsert({
        where: {
          tenantId_studentId_batchId_date: {
            tenantId: auth.tenantId,
            studentId: r.studentId,
            batchId: input.batchId,
            date,
          },
        },
        update: {
          status: r.status,
          remarks: r.remarks ?? null,
          markedById: auth.userId,
        },
        create: {
          tenantId: auth.tenantId,
          studentId: r.studentId,
          batchId: input.batchId,
          date,
          status: r.status,
          remarks: r.remarks ?? null,
          markedById: auth.userId,
        },
      });
    }

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ATTENDANCE_RECORDED",
        entityType: "Attendance",
        entityId: input.batchId,
        details: {
          batchCode: batch.code,
          date: input.date,
          count: input.records.length,
          present,
          absent,
          late,
        },
      },
      tx
    );

    return {
      batchId: input.batchId,
      date: input.date,
      savedCount: input.records.length,
      summary: { present, absent, late },
    };
  });
}

export async function listAttendanceHistory(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    batchId?: string;
    studentId?: string;
    status?: AttendanceStatus;
    from?: string;
    to?: string;
  }
) {
  const [allowedBatches, allowedStudents] = await Promise.all([
    getAllowedBatchIdsForRole(auth),
    getAllowedStudentIdsForRole(auth),
  ]);

  if (filters.batchId && allowedBatches !== null && !allowedBatches.includes(filters.batchId)) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this batch");
  }
  if (filters.studentId && allowedStudents !== null && !allowedStudents.includes(filters.studentId)) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this student");
  }

  const dateFilter: Prisma.DateTimeFilter = {};
  if (filters.from) dateFilter.gte = toUtcDate(filters.from);
  if (filters.to) dateFilter.lte = toUtcDate(filters.to);

  const where: Prisma.AttendanceWhereInput = {
    tenantId: auth.tenantId,
    ...(filters.batchId
      ? { batchId: filters.batchId }
      : allowedBatches !== null
        ? { batchId: { in: allowedBatches } }
        : {}),
    ...(filters.studentId
      ? { studentId: filters.studentId }
      : allowedStudents !== null
        ? { studentId: { in: allowedStudents } }
        : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.from || filters.to ? { date: dateFilter } : {}),
  };

  const skip = (filters.page - 1) * filters.limit;
  const [total, items] = await Promise.all([
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({
      where,
      orderBy: [{ date: "desc" }, { student: { studentCode: "asc" } }],
      skip,
      take: filters.limit,
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
        batch: { select: { id: true, code: true, name: true } },
        markedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

export async function getAttendanceReport(
  auth: TenantAuthContext,
  filters: {
    batchId?: string;
    studentId?: string;
    from?: string;
    to?: string;
  }
) {
  const [allowedBatches, allowedStudents] = await Promise.all([
    getAllowedBatchIdsForRole(auth),
    getAllowedStudentIdsForRole(auth),
  ]);

  if (filters.batchId && allowedBatches !== null && !allowedBatches.includes(filters.batchId)) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this batch");
  }
  if (filters.studentId && allowedStudents !== null && !allowedStudents.includes(filters.studentId)) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this student");
  }

  const dateFilter: Prisma.DateTimeFilter = {};
  if (filters.from) dateFilter.gte = toUtcDate(filters.from);
  if (filters.to) dateFilter.lte = toUtcDate(filters.to);

  const where: Prisma.AttendanceWhereInput = {
    tenantId: auth.tenantId,
    ...(filters.batchId
      ? { batchId: filters.batchId }
      : allowedBatches !== null
        ? { batchId: { in: allowedBatches } }
        : {}),
    ...(filters.studentId
      ? { studentId: filters.studentId }
      : allowedStudents !== null
        ? { studentId: { in: allowedStudents } }
        : {}),
    ...(filters.from || filters.to ? { date: dateFilter } : {}),
  };

  const records = await prisma.attendance.findMany({
    where,
    select: {
      studentId: true,
      batchId: true,
      status: true,
      student: { select: { id: true, studentCode: true, fullName: true } },
      batch: { select: { id: true, code: true, name: true } },
    },
  });

  const byStudent = new Map<
    string,
    {
      studentId: string;
      studentCode: string;
      fullName: string;
      present: number;
      absent: number;
      late: number;
      total: number;
    }
  >();

  let totalPresent = 0;
  let totalAbsent = 0;
  let totalLate = 0;

  for (const r of records) {
    const entry = byStudent.get(r.studentId) ?? {
      studentId: r.student.id,
      studentCode: r.student.studentCode,
      fullName: r.student.fullName,
      present: 0,
      absent: 0,
      late: 0,
      total: 0,
    };
    entry.total += 1;
    if (r.status === AttendanceStatus.PRESENT) {
      entry.present += 1;
      totalPresent += 1;
    } else if (r.status === AttendanceStatus.ABSENT) {
      entry.absent += 1;
      totalAbsent += 1;
    } else {
      entry.late += 1;
      totalLate += 1;
    }
    byStudent.set(r.studentId, entry);
  }

  const totalRecords = records.length;
  const overallRate =
    totalRecords > 0
      ? Number((((totalPresent + totalLate) / totalRecords) * 100).toFixed(1))
      : 0;

  return {
    overall: {
      totalRecords,
      present: totalPresent,
      absent: totalAbsent,
      late: totalLate,
      rate: overallRate,
    },
    students: Array.from(byStudent.values())
      .map((s) => ({
        ...s,
        rate:
          s.total > 0
            ? Number((((s.present + s.late) / s.total) * 100).toFixed(1))
            : 0,
      }))
      .sort((a, b) => a.studentCode.localeCompare(b.studentCode)),
  };
}
