import { prisma } from "../../config/prisma.js";
import {
  EnrollmentStatus,
  ExamStatus,
  ExamType,
  UserRole,
  type Prisma,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";
import {
  assertStudentAccess,
  getAllowedBatchIdsForRole,
  getAllowedStudentIdsForRole,
  getTeacherAssignedBatchIds,
} from "../../utils/tenantScope.js";

export interface GradeThreshold {
  minPercentage: number;
  grade: string;
}

export const DEFAULT_GRADING_SCALE: GradeThreshold[] = [
  { minPercentage: 80, grade: "A+" },
  { minPercentage: 70, grade: "A" },
  { minPercentage: 60, grade: "A-" },
  { minPercentage: 50, grade: "B" },
  { minPercentage: 40, grade: "C" },
  { minPercentage: 33, grade: "D" },
  { minPercentage: 0, grade: "F" },
];

export function resolveGradingScale(websiteConfig: unknown): GradeThreshold[] {
  if (websiteConfig && typeof websiteConfig === "object") {
    const raw = (websiteConfig as Record<string, unknown>).gradingScale;
    if (Array.isArray(raw) && raw.length > 0) {
      const valid = raw
        .filter(
          (item): item is GradeThreshold =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as GradeThreshold).minPercentage === "number" &&
            typeof (item as GradeThreshold).grade === "string" &&
            (item as GradeThreshold).grade.trim().length > 0
        )
        .map((item) => ({
          minPercentage: item.minPercentage,
          grade: item.grade.trim(),
        }))
        .sort((a, b) => b.minPercentage - a.minPercentage);
      if (valid.length > 0) return valid;
    }
  }
  return DEFAULT_GRADING_SCALE;
}

export function computeExamEvaluation(
  marksObtained: number,
  totalMarks: number,
  passMarks: number,
  scale: GradeThreshold[] = DEFAULT_GRADING_SCALE
) {
  const percentage = Number(((marksObtained / totalMarks) * 100).toFixed(2));
  const sortedScale = [...scale].sort(
    (a, b) => b.minPercentage - a.minPercentage
  );
  const matched = sortedScale.find((s) => percentage >= s.minPercentage);
  const grade = matched?.grade ?? "F";
  const isPassed = marksObtained >= passMarks;
  return { percentage, grade, isPassed };
}

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

async function getTenantGradingScale(
  tx: Prisma.TransactionClient | typeof prisma,
  tenantId: string
): Promise<GradeThreshold[]> {
  const tenant = await tx.tenant.findUnique({
    where: { id: tenantId },
    select: { websiteConfig: true },
  });
  return resolveGradingScale(tenant?.websiteConfig);
}

/**
 * Recompute merit list positions using standard competition ranking (1, 2, 2, 4)
 * ordered by marksObtained descending.
 */
async function recomputeExamRanks(
  tx: Prisma.TransactionClient,
  tenantId: string,
  examinationId: string
) {
  const results = await tx.examResult.findMany({
    where: { tenantId, examinationId },
    orderBy: [{ marksObtained: "desc" }, { student: { studentCode: "asc" } }],
    select: { id: true, marksObtained: true },
  });

  let currentRank = 0;
  let lastScore: number | null = null;
  for (let i = 0; i < results.length; i++) {
    const row = results[i]!;
    const score = Number(row.marksObtained);
    if (lastScore === null || score !== lastScore) {
      currentRank = i + 1;
      lastScore = score;
    }
    await tx.examResult.update({
      where: { id: row.id },
      data: { rank: currentRank },
    });
  }
}

async function assertTeacherOrAdminExamAccess(
  auth: TenantAuthContext,
  batchId: string
) {
  if (
    auth.role === UserRole.CENTER_OWNER ||
    auth.role === UserRole.ADMIN_STAFF
  ) {
    return;
  }
  if (auth.role === UserRole.TEACHER && auth.teacherId) {
    const assigned = await getTeacherAssignedBatchIds(
      auth.tenantId,
      auth.teacherId
    );
    if (assigned.includes(batchId)) return;
  }
  throw new AppError(
    403,
    "FORBIDDEN",
    "You are not authorized to manage this examination"
  );
}

export async function listExams(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    search?: string;
    courseId?: string;
    batchId?: string;
    examType?: ExamType;
    status?: ExamStatus;
  }
) {
  const allowedBatches = await getAllowedBatchIdsForRole(auth);
  if (
    filters.batchId &&
    allowedBatches !== null &&
    !allowedBatches.includes(filters.batchId)
  ) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this batch");
  }

  const where: Prisma.ExaminationWhereInput = {
    tenantId: auth.tenantId,
    deletedAt: null,
    ...(filters.courseId ? { courseId: filters.courseId } : {}),
    ...(filters.examType ? { examType: filters.examType } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.batchId
      ? { batchId: filters.batchId }
      : allowedBatches !== null
        ? { batchId: { in: allowedBatches } }
        : {}),
    ...(filters.search
      ? {
          OR: [
            { title: { contains: filters.search, mode: "insensitive" } },
            { subject: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;
  const [total, items] = await Promise.all([
    prisma.examination.count({ where }),
    prisma.examination.findMany({
      where,
      orderBy: [{ examDate: "desc" }, { createdAt: "desc" }],
      skip,
      take: filters.limit,
      include: {
        course: { select: { id: true, name: true, code: true } },
        batch: {
          select: {
            id: true,
            name: true,
            code: true,
            _count: {
              select: {
                studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
              },
            },
          },
        },
        _count: { select: { examResults: true } },
      },
    }),
  ]);

  const isStudentOrGuardian =
    auth.role === UserRole.STUDENT || auth.role === UserRole.GUARDIAN;

  return {
    items: items.map((e) => ({
      ...e,
      totalMarks: Number(e.totalMarks),
      passMarks: Number(e.passMarks),
      _count: {
        examResults:
          isStudentOrGuardian && e.status !== ExamStatus.PUBLISHED
            ? 0
            : e._count.examResults,
      },
    })),
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

export async function getExamDetails(auth: TenantAuthContext, id: string) {
  const exam = await prisma.examination.findFirst({
    where: { id, tenantId: auth.tenantId, deletedAt: null },
    include: {
      course: { select: { id: true, name: true, code: true } },
      batch: {
        select: {
          id: true,
          name: true,
          code: true,
          teacher: { select: { id: true, fullName: true } },
          _count: {
            select: {
              studentBatches: { where: { status: EnrollmentStatus.ACTIVE } },
            },
          },
        },
      },
      _count: { select: { examResults: true } },
    },
  });

  if (!exam) {
    throw new AppError(404, "EXAM_NOT_FOUND", "Examination not found");
  }

  const allowedBatches = await getAllowedBatchIdsForRole(auth);
  if (allowedBatches !== null && !allowedBatches.includes(exam.batchId)) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this examination");
  }

  const isStudentOrGuardian =
    auth.role === UserRole.STUDENT || auth.role === UserRole.GUARDIAN;
  const canViewResults =
    !isStudentOrGuardian || exam.status === ExamStatus.PUBLISHED;

  return {
    ...exam,
    totalMarks: Number(exam.totalMarks),
    passMarks: Number(exam.passMarks),
    resultsPublished: exam.status === ExamStatus.PUBLISHED,
    _count: {
      examResults: canViewResults ? exam._count.examResults : 0,
    },
  };
}

export async function createExam(
  auth: TenantAuthContext,
  data: {
    title: string;
    examType: ExamType;
    subject: string;
    courseId: string;
    batchId: string;
    examDate: string;
    durationMinutes: number;
    totalMarks: number;
    passMarks: number;
    description?: string | null;
  }
) {
  await assertTeacherOrAdminExamAccess(auth, data.batchId);

  return prisma.$transaction(async (tx) => {
    const [course, batch] = await Promise.all([
      tx.course.findFirst({
        where: { id: data.courseId, tenantId: auth.tenantId, deletedAt: null },
        select: { id: true },
      }),
      tx.batch.findFirst({
        where: { id: data.batchId, tenantId: auth.tenantId, deletedAt: null },
        select: { id: true, courseId: true },
      }),
    ]);

    if (!course) {
      throw new AppError(400, "COURSE_NOT_FOUND", "Selected course does not exist");
    }
    if (!batch) {
      throw new AppError(400, "BATCH_NOT_FOUND", "Selected batch does not exist");
    }
    if (batch.courseId !== course.id) {
      throw new AppError(
        400,
        "BATCH_COURSE_MISMATCH",
        "Selected batch does not belong to the chosen course"
      );
    }

    const exam = await tx.examination.create({
      data: {
        tenantId: auth.tenantId,
        title: data.title,
        examType: data.examType,
        subject: data.subject,
        courseId: data.courseId,
        batchId: data.batchId,
        examDate: toUtcDate(data.examDate),
        durationMinutes: data.durationMinutes,
        totalMarks: data.totalMarks,
        passMarks: data.passMarks,
        status: ExamStatus.SCHEDULED,
        description: data.description?.trim() || null,
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, name: true, code: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "EXAM_CREATED",
        entityType: "Examination",
        entityId: exam.id,
        details: { title: exam.title, batchId: exam.batchId },
      },
      tx
    );

    return {
      ...exam,
      totalMarks: Number(exam.totalMarks),
      passMarks: Number(exam.passMarks),
    };
  });
}

export async function updateExam(
  auth: TenantAuthContext,
  id: string,
  data: Partial<{
    title: string;
    examType: ExamType;
    subject: string;
    courseId: string;
    batchId: string;
    examDate: string;
    durationMinutes: number;
    totalMarks: number;
    passMarks: number;
    status: "SCHEDULED" | "ONGOING" | "COMPLETED";
    description: string | null;
  }>
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.examination.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, "EXAM_NOT_FOUND", "Examination not found");
    }

    await assertTeacherOrAdminExamAccess(auth, existing.batchId);

    if (existing.status === ExamStatus.PUBLISHED) {
      if (auth.role === UserRole.TEACHER) {
        throw new AppError(
          403,
          "EXAM_PUBLISHED_LOCKED",
          "Published examinations cannot be edited by teachers"
        );
      }
      if (data.status !== undefined || data.totalMarks !== undefined || data.passMarks !== undefined) {
        throw new AppError(
          400,
          "EXAM_PUBLISHED_LOCKED",
          "Unpublish the examination before modifying marks configuration or status"
        );
      }
    }

    const nextCourseId = data.courseId ?? existing.courseId;
    const nextBatchId = data.batchId ?? existing.batchId;
    if (data.courseId !== undefined || data.batchId !== undefined) {
      await assertTeacherOrAdminExamAccess(auth, nextBatchId);
      const batch = await tx.batch.findFirst({
        where: { id: nextBatchId, tenantId: auth.tenantId, deletedAt: null },
        select: { id: true, courseId: true },
      });
      if (!batch) {
        throw new AppError(400, "BATCH_NOT_FOUND", "Selected batch not found");
      }
      if (batch.courseId !== nextCourseId) {
        throw new AppError(
          400,
          "BATCH_COURSE_MISMATCH",
          "Selected batch does not belong to the chosen course"
        );
      }
      const resultCount = await tx.examResult.count({
        where: { tenantId: auth.tenantId, examinationId: existing.id },
      });
      if (resultCount > 0 && nextBatchId !== existing.batchId) {
        throw new AppError(
          400,
          "EXAM_HAS_RESULTS",
          "Cannot change batch after marks have already been entered"
        );
      }
    }

    const nextTotalMarks = data.totalMarks ?? Number(existing.totalMarks);
    const nextPassMarks = data.passMarks ?? Number(existing.passMarks);
    if (nextPassMarks > nextTotalMarks) {
      throw new AppError(
        400,
        "INVALID_MARKS_BOUNDS",
        "Passing marks cannot exceed total marks"
      );
    }

    const existingResults = await tx.examResult.findMany({
      where: { tenantId: auth.tenantId, examinationId: existing.id },
      select: { id: true, marksObtained: true },
    });
    for (const r of existingResults) {
      if (Number(r.marksObtained) > nextTotalMarks) {
        throw new AppError(
          400,
          "MARKS_EXCEED_NEW_TOTAL",
          `Existing recorded score (${Number(r.marksObtained)}) exceeds new total marks (${nextTotalMarks})`
        );
      }
    }

    const updated = await tx.examination.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.examType !== undefined ? { examType: data.examType } : {}),
        ...(data.subject !== undefined ? { subject: data.subject } : {}),
        ...(data.courseId !== undefined ? { courseId: data.courseId } : {}),
        ...(data.batchId !== undefined ? { batchId: data.batchId } : {}),
        ...(data.examDate !== undefined ? { examDate: toUtcDate(data.examDate) } : {}),
        ...(data.durationMinutes !== undefined
          ? { durationMinutes: data.durationMinutes }
          : {}),
        ...(data.totalMarks !== undefined ? { totalMarks: data.totalMarks } : {}),
        ...(data.passMarks !== undefined ? { passMarks: data.passMarks } : {}),
        ...(data.status !== undefined ? { status: data.status as ExamStatus } : {}),
        ...(data.description !== undefined
          ? { description: data.description?.trim() || null }
          : {}),
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, name: true, code: true } },
      },
    });

    if (
      existingResults.length > 0 &&
      (data.totalMarks !== undefined || data.passMarks !== undefined)
    ) {
      const scale = await getTenantGradingScale(tx, auth.tenantId);
      for (const r of existingResults) {
        const evalRes = computeExamEvaluation(
          Number(r.marksObtained),
          nextTotalMarks,
          nextPassMarks,
          scale
        );
        await tx.examResult.update({
          where: { id: r.id },
          data: {
            percentage: evalRes.percentage,
            grade: evalRes.grade,
            isPassed: evalRes.isPassed,
          },
        });
      }
      await recomputeExamRanks(tx, auth.tenantId, existing.id);
    }

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "EXAM_UPDATED",
        entityType: "Examination",
        entityId: updated.id,
        details: { title: updated.title },
      },
      tx
    );

    return {
      ...updated,
      totalMarks: Number(updated.totalMarks),
      passMarks: Number(updated.passMarks),
    };
  });
}

export async function archiveExam(auth: TenantAuthContext, id: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.examination.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, "EXAM_NOT_FOUND", "Examination not found");
    }

    await tx.examination.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "EXAM_ARCHIVED",
        entityType: "Examination",
        entityId: existing.id,
        details: { title: existing.title },
      },
      tx
    );

    return { id: existing.id };
  });
}

export async function getExamMarksSheet(
  auth: TenantAuthContext,
  examId: string
) {
  const exam = await prisma.examination.findFirst({
    where: { id: examId, tenantId: auth.tenantId, deletedAt: null },
    include: {
      course: { select: { id: true, name: true, code: true } },
      batch: { select: { id: true, name: true, code: true } },
    },
  });
  if (!exam) {
    throw new AppError(404, "EXAM_NOT_FOUND", "Examination not found");
  }

  await assertTeacherOrAdminExamAccess(auth, exam.batchId);

  const [enrollments, existingResults] = await Promise.all([
    prisma.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        batchId: exam.batchId,
        status: EnrollmentStatus.ACTIVE,
        student: { deletedAt: null },
      },
      orderBy: { student: { studentCode: "asc" } },
      select: {
        studentId: true,
        student: {
          select: { id: true, studentCode: true, fullName: true },
        },
      },
    }),
    prisma.examResult.findMany({
      where: { tenantId: auth.tenantId, examinationId: exam.id },
      select: {
        id: true,
        studentId: true,
        marksObtained: true,
        percentage: true,
        grade: true,
        isPassed: true,
        rank: true,
        remarks: true,
      },
    }),
  ]);

  const resultMap = new Map(existingResults.map((r) => [r.studentId, r]));

  return {
    exam: {
      ...exam,
      totalMarks: Number(exam.totalMarks),
      passMarks: Number(exam.passMarks),
    },
    rows: enrollments.map((e) => {
      const res = resultMap.get(e.studentId);
      return {
        resultId: res?.id ?? null,
        studentId: e.student.id,
        studentCode: e.student.studentCode,
        fullName: e.student.fullName,
        marksObtained: res ? Number(res.marksObtained) : null,
        percentage: res ? Number(res.percentage) : null,
        grade: res?.grade ?? null,
        isPassed: res?.isPassed ?? null,
        rank: res?.rank ?? null,
        remarks: res?.remarks ?? null,
      };
    }),
  };
}

export async function saveBulkMarks(
  auth: TenantAuthContext,
  examId: string,
  input: {
    records: Array<{
      studentId: string;
      marksObtained: number;
      remarks?: string | null;
    }>;
  }
) {
  const seen = new Set<string>();
  for (const r of input.records) {
    if (seen.has(r.studentId)) {
      throw new AppError(
        400,
        "DUPLICATE_STUDENT_MARKS",
        "Duplicate student entries found in marks submission"
      );
    }
    seen.add(r.studentId);
  }

  return prisma.$transaction(async (tx) => {
    const exam = await tx.examination.findFirst({
      where: { id: examId, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!exam) {
      throw new AppError(404, "EXAM_NOT_FOUND", "Examination not found");
    }

    await assertTeacherOrAdminExamAccess(auth, exam.batchId);

    if (exam.status === ExamStatus.PUBLISHED) {
      throw new AppError(
        400,
        "EXAM_RESULTS_LOCKED",
        "Published examination results are locked; unpublish or use controlled admin correction"
      );
    }

    const totalMarks = Number(exam.totalMarks);
    const passMarks = Number(exam.passMarks);
    for (const r of input.records) {
      if (r.marksObtained < 0 || r.marksObtained > totalMarks) {
        throw new AppError(
          400,
          "INVALID_MARKS_RANGE",
          `Marks (${r.marksObtained}) must be between 0 and ${totalMarks}`
        );
      }
    }

    const requestedIds = input.records.map((r) => r.studentId);
    const activeEnrollments = await tx.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        batchId: exam.batchId,
        studentId: { in: requestedIds },
        status: EnrollmentStatus.ACTIVE,
        student: { deletedAt: null },
      },
      select: { studentId: true },
    });
    const enrolledSet = new Set(activeEnrollments.map((e) => e.studentId));
    for (const sid of requestedIds) {
      if (!enrolledSet.has(sid)) {
        throw new AppError(
          400,
          "STUDENT_NOT_IN_BATCH",
          "One or more students are not actively enrolled in this examination's batch"
        );
      }
    }

    const scale = await getTenantGradingScale(tx, auth.tenantId);

    for (const r of input.records) {
      const evalRes = computeExamEvaluation(
        r.marksObtained,
        totalMarks,
        passMarks,
        scale
      );
      await tx.examResult.upsert({
        where: {
          tenantId_examinationId_studentId: {
            tenantId: auth.tenantId,
            examinationId: exam.id,
            studentId: r.studentId,
          },
        },
        update: {
          marksObtained: r.marksObtained,
          percentage: evalRes.percentage,
          grade: evalRes.grade,
          isPassed: evalRes.isPassed,
          remarks: r.remarks?.trim() || null,
          enteredById: auth.userId,
        },
        create: {
          tenantId: auth.tenantId,
          examinationId: exam.id,
          batchId: exam.batchId,
          studentId: r.studentId,
          marksObtained: r.marksObtained,
          percentage: evalRes.percentage,
          grade: evalRes.grade,
          isPassed: evalRes.isPassed,
          remarks: r.remarks?.trim() || null,
          enteredById: auth.userId,
        },
      });
    }

    await recomputeExamRanks(tx, auth.tenantId, exam.id);

    if (
      exam.status === ExamStatus.SCHEDULED ||
      exam.status === ExamStatus.ONGOING
    ) {
      await tx.examination.update({
        where: { id: exam.id },
        data: { status: ExamStatus.COMPLETED },
      });
    }

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "EXAM_MARKS_RECORDED",
        entityType: "Examination",
        entityId: exam.id,
        details: { count: input.records.length, title: exam.title },
      },
      tx
    );

    return {
      examinationId: exam.id,
      savedCount: input.records.length,
    };
  });
}

export async function publishOrUnpublishExam(
  auth: TenantAuthContext,
  examId: string,
  publish: boolean
) {
  return prisma.$transaction(async (tx) => {
    const exam = await tx.examination.findFirst({
      where: { id: examId, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!exam) {
      throw new AppError(404, "EXAM_NOT_FOUND", "Examination not found");
    }

    if (publish) {
      const resultsCount = await tx.examResult.count({
        where: { tenantId: auth.tenantId, examinationId: exam.id },
      });
      if (resultsCount === 0) {
        throw new AppError(
          400,
          "NO_RESULTS_TO_PUBLISH",
          "Enter marks for at least one student before publishing results"
        );
      }
      await recomputeExamRanks(tx, auth.tenantId, exam.id);
    }

    const nextStatus = publish ? ExamStatus.PUBLISHED : ExamStatus.COMPLETED;
    const updated = await tx.examination.update({
      where: { id: exam.id },
      data: { status: nextStatus },
      include: {
        course: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, name: true, code: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: publish ? "EXAM_RESULTS_PUBLISHED" : "EXAM_RESULTS_UNPUBLISHED",
        entityType: "Examination",
        entityId: exam.id,
        details: { title: exam.title, status: nextStatus },
      },
      tx
    );

    return {
      ...updated,
      totalMarks: Number(updated.totalMarks),
      passMarks: Number(updated.passMarks),
    };
  });
}

export async function correctExamResult(
  auth: TenantAuthContext,
  examId: string,
  resultId: string,
  input: {
    marksObtained: number;
    reason: string;
    remarks?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const [exam, existingResult] = await Promise.all([
      tx.examination.findFirst({
        where: { id: examId, tenantId: auth.tenantId, deletedAt: null },
      }),
      tx.examResult.findFirst({
        where: { id: resultId, tenantId: auth.tenantId, examinationId: examId },
      }),
    ]);

    if (!exam) {
      throw new AppError(404, "EXAM_NOT_FOUND", "Examination not found");
    }
    if (!existingResult) {
      throw new AppError(404, "RESULT_NOT_FOUND", "Examination result not found");
    }

    const totalMarks = Number(exam.totalMarks);
    const passMarks = Number(exam.passMarks);
    if (input.marksObtained < 0 || input.marksObtained > totalMarks) {
      throw new AppError(
        400,
        "INVALID_MARKS_RANGE",
        `Marks (${input.marksObtained}) must be between 0 and ${totalMarks}`
      );
    }

    const scale = await getTenantGradingScale(tx, auth.tenantId);
    const evalRes = computeExamEvaluation(
      input.marksObtained,
      totalMarks,
      passMarks,
      scale
    );

    const previousMarks = Number(existingResult.marksObtained);
    await tx.examResult.update({
      where: { id: existingResult.id },
      data: {
        marksObtained: input.marksObtained,
        percentage: evalRes.percentage,
        grade: evalRes.grade,
        isPassed: evalRes.isPassed,
        remarks:
          input.remarks !== undefined
            ? input.remarks?.trim() || null
            : existingResult.remarks,
        enteredById: auth.userId,
      },
    });

    await recomputeExamRanks(tx, auth.tenantId, exam.id);

    const updated = await tx.examResult.findUniqueOrThrow({
      where: { id: existingResult.id },
      include: {
        student: { select: { id: true, studentCode: true, fullName: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "EXAM_RESULT_CORRECTED",
        entityType: "ExamResult",
        entityId: updated.id,
        details: {
          examinationId: exam.id,
          studentId: existingResult.studentId,
          previousMarks,
          newMarks: input.marksObtained,
          reason: input.reason,
        },
      },
      tx
    );

    return {
      ...updated,
      marksObtained: Number(updated.marksObtained),
      percentage: Number(updated.percentage),
    };
  });
}

export async function getExamMeritList(auth: TenantAuthContext, examId: string) {
  const exam = await prisma.examination.findFirst({
    where: { id: examId, tenantId: auth.tenantId, deletedAt: null },
    include: {
      course: { select: { id: true, name: true, code: true } },
      batch: { select: { id: true, name: true, code: true } },
    },
  });
  if (!exam) {
    throw new AppError(404, "EXAM_NOT_FOUND", "Examination not found");
  }

  const allowedBatches = await getAllowedBatchIdsForRole(auth);
  if (allowedBatches !== null && !allowedBatches.includes(exam.batchId)) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this examination");
  }

  const isStudentOrGuardian =
    auth.role === UserRole.STUDENT || auth.role === UserRole.GUARDIAN;
  if (isStudentOrGuardian && exam.status !== ExamStatus.PUBLISHED) {
    throw new AppError(
      403,
      "RESULTS_NOT_PUBLISHED",
      "Results for this examination have not been published yet"
    );
  }

  const results = await prisma.examResult.findMany({
    where: { tenantId: auth.tenantId, examinationId: exam.id },
    orderBy: [
      { rank: "asc" },
      { marksObtained: "desc" },
      { student: { studentCode: "asc" } },
    ],
    include: {
      student: { select: { id: true, studentCode: true, fullName: true } },
    },
  });

  const passedCount = results.filter((r) => r.isPassed).length;
  const totalAppeared = results.length;
  const failedCount = totalAppeared - passedCount;
  const highestMarks =
    totalAppeared > 0
      ? Math.max(...results.map((r) => Number(r.marksObtained)))
      : 0;
  const averageMarks =
    totalAppeared > 0
      ? Number(
          (
            results.reduce((s, r) => s + Number(r.marksObtained), 0) /
            totalAppeared
          ).toFixed(2)
        )
      : 0;

  return {
    exam: {
      ...exam,
      totalMarks: Number(exam.totalMarks),
      passMarks: Number(exam.passMarks),
    },
    statistics: {
      totalAppeared,
      passedCount,
      failedCount,
      passRate:
        totalAppeared > 0
          ? Number(((passedCount / totalAppeared) * 100).toFixed(1))
          : 0,
      highestMarks,
      averageMarks,
    },
    meritList: results.map((r) => ({
      id: r.id,
      rank: r.rank,
      studentId: r.studentId,
      studentCode: r.student.studentCode,
      fullName: r.student.fullName,
      marksObtained: Number(r.marksObtained),
      totalMarks: Number(exam.totalMarks),
      percentage: Number(r.percentage),
      grade: r.grade,
      isPassed: r.isPassed,
      remarks: r.remarks,
    })),
  };
}

export async function getStudentOrMyResults(
  auth: TenantAuthContext,
  filters: {
    studentId?: string;
    batchId?: string;
    examId?: string;
  }
) {
  if (filters.studentId) {
    await assertStudentAccess(auth, filters.studentId);
  }

  const allowedStudents = await getAllowedStudentIdsForRole(auth);
  const allowedBatches = await getAllowedBatchIdsForRole(auth);

  if (
    filters.batchId &&
    allowedBatches !== null &&
    !allowedBatches.includes(filters.batchId)
  ) {
    throw new AppError(403, "FORBIDDEN", "Access denied for this batch");
  }

  const isStudentOrGuardian =
    auth.role === UserRole.STUDENT || auth.role === UserRole.GUARDIAN;

  const where: Prisma.ExamResultWhereInput = {
    tenantId: auth.tenantId,
    examination: {
      deletedAt: null,
      ...(isStudentOrGuardian ? { status: ExamStatus.PUBLISHED } : {}),
    },
    ...(filters.examId ? { examinationId: filters.examId } : {}),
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
  };

  const results = await prisma.examResult.findMany({
    where,
    orderBy: [
      { examination: { examDate: "desc" } },
      { student: { studentCode: "asc" } },
    ],
    include: {
      student: { select: { id: true, studentCode: true, fullName: true } },
      examination: {
        select: {
          id: true,
          title: true,
          examType: true,
          subject: true,
          examDate: true,
          totalMarks: true,
          passMarks: true,
          status: true,
          course: { select: { id: true, name: true, code: true } },
          batch: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });

  return results.map((r) => ({
    id: r.id,
    studentId: r.studentId,
    student: r.student,
    examinationId: r.examinationId,
    examination: {
      ...r.examination,
      totalMarks: Number(r.examination.totalMarks),
      passMarks: Number(r.examination.passMarks),
    },
    marksObtained: Number(r.marksObtained),
    percentage: Number(r.percentage),
    grade: r.grade,
    isPassed: r.isPassed,
    rank: r.rank,
    remarks: r.remarks,
  }));
}
