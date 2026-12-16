import { prisma } from "../../config/prisma.js";
import {
  AttendanceStatus,
  EnrollmentStatus,
  ExamStatus,
  FeeStatus,
  NoticeAudience,
  StudentStatus,
  UserRole,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { AppError } from "../../utils/errors.js";
import {
  getGuardianLinkedStudentIds,
  getTeacherAssignedBatchIds,
} from "../../utils/tenantScope.js";

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatDateIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatShortDate(d: Date): string {
  return `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

async function buildAttendanceSeries(
  tenantId: string,
  batchIds?: string[]
) {
  const grouped = await prisma.attendance.groupBy({
    by: ["date", "status"],
    where: {
      tenantId,
      ...(batchIds ? { batchId: { in: batchIds } } : {}),
    },
    _count: { _all: true },
    orderBy: { date: "asc" },
  });

  const byDate = new Map<
    string,
    { dateObj: Date; present: number; absent: number; late: number }
  >();

  for (const row of grouped) {
    const key = formatDateIso(row.date);
    const entry = byDate.get(key) ?? {
      dateObj: row.date,
      present: 0,
      absent: 0,
      late: 0,
    };
    if (row.status === AttendanceStatus.PRESENT) entry.present += row._count._all;
    else if (row.status === AttendanceStatus.ABSENT) entry.absent += row._count._all;
    else if (row.status === AttendanceStatus.LATE) entry.late += row._count._all;
    byDate.set(key, entry);
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-10)
    .map(([date, stats]) => {
      const total = stats.present + stats.absent + stats.late;
      const attended = stats.present + stats.late;
      const rate = total > 0 ? Number(((attended / total) * 100).toFixed(1)) : 0;
      return {
        date,
        label: formatShortDate(stats.dateObj),
        present: stats.present,
        absent: stats.absent,
        late: stats.late,
        total,
        rate,
      };
    });
}

async function buildAdminDashboard(auth: TenantAuthContext) {
  const tenantId = auth.tenantId;
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const currentMonth = now.getUTCMonth() + 1;
  const currentYear = now.getUTCFullYear();

  const [
    totalStudents,
    activeStudents,
    totalTeachers,
    activeTeachers,
    totalBatches,
    activeBatches,
    todayAttGrouped,
    attendanceSeries,
    allFeeRecords,
    recentInquiries,
    recentStudents,
    recentActivities,
    publishedNoticesCount,
    pendingInquiriesCount,
  ] = await Promise.all([
    prisma.student.count({ where: { tenantId, deletedAt: null } }),
    prisma.student.count({
      where: { tenantId, deletedAt: null, status: StudentStatus.ACTIVE },
    }),
    prisma.teacher.count({ where: { tenantId, deletedAt: null } }),
    prisma.teacher.count({
      where: { tenantId, deletedAt: null, status: "ACTIVE" },
    }),
    prisma.batch.count({ where: { tenantId, deletedAt: null } }),
    prisma.batch.count({
      where: { tenantId, deletedAt: null, status: "ACTIVE" },
    }),
    prisma.attendance.groupBy({
      by: ["status"],
      where: { tenantId, date: todayUtc },
      _count: { _all: true },
    }),
    buildAttendanceSeries(tenantId),
    prisma.feeRecord.findMany({
      where: { tenantId },
      select: {
        billingYear: true,
        billingMonth: true,
        amountDue: true,
        discountAmount: true,
        amountPaid: true,
        status: true,
      },
    }),
    prisma.admissionInquiry.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        applicantName: true,
        phone: true,
        source: true,
        status: true,
        createdAt: true,
        interestedCourse: { select: { name: true } },
      },
    }),
    prisma.student.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: [{ admissionDate: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        studentCode: true,
        fullName: true,
        status: true,
        admissionDate: true,
        primaryCourse: { select: { name: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        details: true,
        createdAt: true,
        user: { select: { name: true, role: true } },
      },
    }),
    prisma.notice.count({
      where: { tenantId, deletedAt: null, isPublished: true },
    }),
    prisma.admissionInquiry.count({
      where: {
        tenantId,
        deletedAt: null,
        status: { in: ["NEW", "CONTACTED", "INTERESTED"] },
      },
    }),
  ]);

  let todayPresent = 0;
  let todayAbsent = 0;
  let todayLate = 0;
  for (const row of todayAttGrouped) {
    if (row.status === AttendanceStatus.PRESENT) todayPresent = row._count._all;
    if (row.status === AttendanceStatus.ABSENT) todayAbsent = row._count._all;
    if (row.status === AttendanceStatus.LATE) todayLate = row._count._all;
  }
  const todayTotal = todayPresent + todayAbsent + todayLate;
  const todayRate =
    todayTotal > 0
      ? Number((((todayPresent + todayLate) / todayTotal) * 100).toFixed(1))
      : 0;

  const latestSession =
    attendanceSeries.length > 0
      ? attendanceSeries[attendanceSeries.length - 1]!
      : null;

  let monthlyFeeCollection = 0;
  let monthlyFeeBilled = 0;
  let outstandingDueFees = 0;
  let unpaidRecordCount = 0;
  const monthBuckets = new Map<
    string,
    { year: number; month: number; billed: number; collected: number }
  >();

  for (const rec of allFeeRecords) {
    const netDue = Math.max(
      0,
      Number(rec.amountDue) - Number(rec.discountAmount)
    );
    const paid = Number(rec.amountPaid);
    const remaining = Math.max(0, netDue - paid);

    if (rec.billingYear === currentYear && rec.billingMonth === currentMonth) {
      monthlyFeeCollection += paid;
      monthlyFeeBilled += netDue;
    }

    if (
      rec.status === FeeStatus.UNPAID ||
      rec.status === FeeStatus.PARTIAL
    ) {
      outstandingDueFees += remaining;
      if (remaining > 0) unpaidRecordCount += 1;
    }

    const key = `${rec.billingYear}-${String(rec.billingMonth).padStart(2, "0")}`;
    const bucket = monthBuckets.get(key) ?? {
      year: rec.billingYear,
      month: rec.billingMonth,
      billed: 0,
      collected: 0,
    };
    bucket.billed += netDue;
    bucket.collected += paid;
    monthBuckets.set(key, bucket);
  }

  const monthlyRevenueOverview = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([, b]) => ({
      label: `${MONTH_NAMES[b.month - 1]} ${b.year}`,
      billed: Number(b.billed.toFixed(2)),
      collected: Number(b.collected.toFixed(2)),
      due: Number(Math.max(0, b.billed - b.collected).toFixed(2)),
    }));

  return {
    role: auth.role,
    tenant: auth.tenant,
    kpis: {
      totalStudents,
      activeStudents,
      totalTeachers,
      activeTeachers,
      totalBatches,
      activeBatches,
      todayAttendance: {
        date: formatDateIso(todayUtc),
        present: todayPresent,
        absent: todayAbsent,
        late: todayLate,
        total: todayTotal,
        rate: todayRate,
        latestSession,
      },
      monthlyFeeCollection: {
        monthLabel: `${MONTH_NAMES[currentMonth - 1]} ${currentYear}`,
        collected: Number(monthlyFeeCollection.toFixed(2)),
        billed: Number(monthlyFeeBilled.toFixed(2)),
      },
      outstandingDueFees: {
        amount: Number(outstandingDueFees.toFixed(2)),
        unpaidRecordCount,
      },
      pendingInquiriesCount,
      publishedNoticesCount,
    },
    charts: {
      attendanceOverview: attendanceSeries,
      monthlyRevenueOverview,
    },
    recentAdmissions: {
      inquiries: recentInquiries,
      enrolledStudents: recentStudents,
    },
    recentActivities,
  };
}

async function buildTeacherDashboard(auth: TenantAuthContext) {
  const tenantId = auth.tenantId;
  const assignedBatchIds = auth.teacherId
    ? await getTeacherAssignedBatchIds(tenantId, auth.teacherId)
    : [];

  const [batches, routine, attendanceSeries, exams, notices] = await Promise.all([
    assignedBatchIds.length > 0
      ? prisma.batch.findMany({
          where: { tenantId, id: { in: assignedBatchIds }, deletedAt: null },
          include: {
            course: { select: { name: true, code: true } },
            _count: {
              select: {
                studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
              },
            },
          },
          orderBy: { name: "asc" },
        })
      : [],
    auth.teacherId
      ? prisma.classRoutine.findMany({
          where: { tenantId, teacherId: auth.teacherId, batch: { deletedAt: null } },
          include: { batch: { select: { name: true, code: true } } },
          orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
        })
      : [],
    assignedBatchIds.length > 0
      ? buildAttendanceSeries(tenantId, assignedBatchIds)
      : [],
    assignedBatchIds.length > 0
      ? prisma.examination.findMany({
          where: { tenantId, batchId: { in: assignedBatchIds }, deletedAt: null },
          include: {
            batch: { select: { name: true } },
            _count: { select: { examResults: true } },
          },
          orderBy: { examDate: "desc" },
          take: 5,
        })
      : [],
    prisma.notice.findMany({
      where: {
        tenantId,
        deletedAt: null,
        isPublished: true,
        targetAudience: { in: [NoticeAudience.ALL, NoticeAudience.TEACHERS] },
      },
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      take: 5,
      select: {
        id: true,
        title: true,
        category: true,
        publishedAt: true,
        isPinned: true,
      },
    }),
  ]);

  const totalAssignedStudents =
    assignedBatchIds.length > 0
      ? (
          await prisma.studentBatch.findMany({
            where: {
              tenantId,
              batchId: { in: assignedBatchIds },
              status: EnrollmentStatus.ACTIVE,
              student: { deletedAt: null },
            },
            distinct: ["studentId"],
            select: { studentId: true },
          })
        ).length
      : 0;

  return {
    role: auth.role,
    tenant: auth.tenant,
    kpis: {
      assignedBatches: batches.length,
      assignedStudents: totalAssignedStudents,
      weeklyClasses: routine.length,
      upcomingExams: exams.filter((e) => e.status === ExamStatus.SCHEDULED).length,
    },
    assignedBatches: batches.map((b) => ({
      id: b.id,
      code: b.code,
      name: b.name,
      courseName: b.course.name,
      scheduleDays: b.scheduleDays,
      startTime: b.startTime,
      endTime: b.endTime,
      room: b.room,
      studentCount: b._count.studentBatches,
    })),
    routine: routine.map((r) => ({
      id: r.id,
      dayOfWeek: r.dayOfWeek,
      startTime: r.startTime,
      endTime: r.endTime,
      subject: r.subject,
      room: r.room,
      batchName: r.batch.name,
    })),
    charts: {
      attendanceOverview: attendanceSeries,
    },
    examinations: exams.map((e) => ({
      id: e.id,
      title: e.title,
      subject: e.subject,
      batchName: e.batch.name,
      examDate: e.examDate,
      status: e.status,
      resultCount: e._count.examResults,
    })),
    notices,
  };
}

async function getStudentDashboardSummary(tenantId: string, studentId: string) {
  const [student, attendances, feeRecords, results] = await Promise.all([
    prisma.student.findFirst({
      where: { id: studentId, tenantId, deletedAt: null },
      select: {
        id: true,
        studentCode: true,
        fullName: true,
        status: true,
        primaryCourse: { select: { name: true } },
        studentBatches: {
          where: { status: EnrollmentStatus.ACTIVE, batch: { deletedAt: null } },
          orderBy: { batch: { code: "asc" } },
          include: {
            batch: {
              include: {
                course: { select: { name: true } },
                classRoutines: {
                  orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
                },
              },
            },
          },
        },
      },
    }),
    prisma.attendance.findMany({
      where: { tenantId, studentId },
      select: { status: true, date: true },
      orderBy: { date: "desc" },
    }),
    prisma.feeRecord.findMany({
      where: { tenantId, studentId },
      include: { course: { select: { name: true } } },
      orderBy: [{ billingYear: "desc" }, { billingMonth: "desc" }],
    }),
    prisma.examResult.findMany({
      where: {
        tenantId,
        studentId,
        examination: { status: ExamStatus.PUBLISHED, deletedAt: null },
      },
      include: {
        examination: {
          select: { title: true, subject: true, examDate: true, totalMarks: true },
        },
      },
      orderBy: { examination: { examDate: "desc" } },
      take: 6,
    }),
  ]);

  if (!student) return null;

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
    student: {
      id: student.id,
      studentCode: student.studentCode,
      fullName: student.fullName,
      status: student.status,
      primaryCourseName: student.primaryCourse.name,
    },
    batches: student.studentBatches.map((sb) => ({
      id: sb.batch.id,
      name: sb.batch.name,
      code: sb.batch.code,
      courseName: sb.batch.course.name,
      scheduleDays: sb.batch.scheduleDays,
      startTime: sb.batch.startTime,
      endTime: sb.batch.endTime,
      room: sb.batch.room,
      routines: sb.batch.classRoutines,
    })),
    attendanceSummary: {
      present,
      absent,
      late,
      total: attTotal,
      rate: attRate,
    },
    feeSummary: {
      totalBilled: Number(totalBilled.toFixed(2)),
      totalPaid: Number(totalPaid.toFixed(2)),
      totalDue: Number(totalDue.toFixed(2)),
      recentRecords: feeRecords.slice(0, 6).map((f) => ({
        id: f.id,
        courseName: f.course.name,
        billingMonth: f.billingMonth,
        billingYear: f.billingYear,
        amountDue: Number(f.amountDue) - Number(f.discountAmount),
        amountPaid: Number(f.amountPaid),
        status: f.status,
      })),
    },
    examResults: results.map((r) => ({
      id: r.id,
      title: r.examination.title,
      subject: r.examination.subject,
      examDate: r.examination.examDate,
      marksObtained: Number(r.marksObtained),
      totalMarks: Number(r.examination.totalMarks),
      percentage: Number(r.percentage),
      grade: r.grade,
      rank: r.rank,
      isPassed: r.isPassed,
    })),
  };
}

async function buildStudentDashboard(auth: TenantAuthContext) {
  const [summary, notices] = await Promise.all([
    auth.studentId
      ? getStudentDashboardSummary(auth.tenantId, auth.studentId)
      : null,
    prisma.notice.findMany({
      where: {
        tenantId: auth.tenantId,
        deletedAt: null,
        isPublished: true,
        targetAudience: { in: [NoticeAudience.ALL, NoticeAudience.STUDENTS] },
      },
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      take: 6,
      select: {
        id: true,
        title: true,
        category: true,
        publishedAt: true,
        isPinned: true,
      },
    }),
  ]);

  return {
    role: auth.role,
    tenant: auth.tenant,
    profile: summary,
    notices,
  };
}

async function buildGuardianDashboard(
  auth: TenantAuthContext,
  requestedStudentId?: string
) {
  const linkedStudentIds = await getGuardianLinkedStudentIds(
    auth.tenantId,
    auth.userId
  );

  if (requestedStudentId && !linkedStudentIds.includes(requestedStudentId)) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this student");
  }

  const [students, notices] = await Promise.all([
    Promise.all(
      linkedStudentIds.map((sid) =>
        getStudentDashboardSummary(auth.tenantId, sid)
      )
    ),
    prisma.notice.findMany({
      where: {
        tenantId: auth.tenantId,
        deletedAt: null,
        isPublished: true,
        targetAudience: { in: [NoticeAudience.ALL, NoticeAudience.GUARDIANS] },
      },
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      take: 6,
      select: {
        id: true,
        title: true,
        category: true,
        publishedAt: true,
        isPinned: true,
      },
    }),
  ]);

  const validStudents = students.filter(
    (s): s is NonNullable<typeof s> => s !== null
  );

  const combinedDue = validStudents.reduce(
    (acc, s) => acc + s.feeSummary.totalDue,
    0
  );

  const selectedStudent =
    (requestedStudentId
      ? validStudents.find((s) => s.student.id === requestedStudentId)
      : validStudents[0]) ?? null;

  return {
    role: auth.role,
    tenant: auth.tenant,
    summary: {
      linkedStudentsCount: validStudents.length,
      combinedDueFees: Number(combinedDue.toFixed(2)),
    },
    selectedStudentId: selectedStudent?.student.id ?? null,
    selectedStudent,
    linkedStudents: validStudents,
    notices,
  };
}

export async function getDashboardOverview(
  auth: TenantAuthContext,
  selectedStudentId?: string
) {
  if (
    auth.role === UserRole.CENTER_OWNER ||
    auth.role === UserRole.ADMIN_STAFF
  ) {
    return buildAdminDashboard(auth);
  }
  if (auth.role === UserRole.TEACHER) {
    return buildTeacherDashboard(auth);
  }
  if (auth.role === UserRole.STUDENT) {
    if (selectedStudentId && selectedStudentId !== auth.studentId) {
      throw new AppError(403, "FORBIDDEN", "Access denied for this student");
    }
    return buildStudentDashboard(auth);
  }
  return buildGuardianDashboard(auth, selectedStudentId);
}
