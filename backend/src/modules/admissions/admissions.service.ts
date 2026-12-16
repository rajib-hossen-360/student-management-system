import { prisma } from "../../config/prisma.js";
import {
  ApplicationStatus,
  EnrollmentStatus,
  FeeStatus,
  Gender,
  InquirySource,
  LeadStatus,
  StudentStatus,
  type Prisma,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import {
  generateNextApplicationRef,
  generateNextStudentCode,
} from "../../utils/codes.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizePhone(value: string): string {
  return value.replace(/[^0-9+]/g, "");
}

async function assertCourseAndOptionalBatch(
  tx: Prisma.TransactionClient,
  tenantId: string,
  courseId: string,
  preferredBatchId?: string | null
) {
  const course = await tx.course.findFirst({
    where: { id: courseId, tenantId, deletedAt: null },
    select: {
      id: true,
      name: true,
      code: true,
      admissionFee: true,
      monthlyFee: true,
    },
  });
  if (!course) {
    throw new AppError(400, "COURSE_NOT_FOUND", "Selected course does not exist");
  }

  if (preferredBatchId) {
    const batch = await tx.batch.findFirst({
      where: { id: preferredBatchId, tenantId, deletedAt: null },
      select: { id: true, courseId: true },
    });
    if (!batch) {
      throw new AppError(400, "BATCH_NOT_FOUND", "Selected batch does not exist");
    }
    if (batch.courseId !== course.id) {
      throw new AppError(
        400,
        "BATCH_COURSE_MISMATCH",
        "Preferred batch does not belong to the selected course"
      );
    }
  }

  return course;
}

export async function getAdmissionOverview(auth: TenantAuthContext) {
  const tenantId = auth.tenantId;
  const [enquiryGrouped, appGrouped] = await Promise.all([
    prisma.admissionInquiry.groupBy({
      by: ["status"],
      where: { tenantId, deletedAt: null },
      _count: { _all: true },
    }),
    prisma.admissionApplication.groupBy({
      by: ["status"],
      where: { tenantId, deletedAt: null },
      _count: { _all: true },
    }),
  ]);

  const enquiryByStatus: Record<LeadStatus, number> = {
    NEW: 0,
    CONTACTED: 0,
    INTERESTED: 0,
    ENROLLED: 0,
    NOT_INTERESTED: 0,
  };
  let totalEnquiries = 0;
  for (const row of enquiryGrouped) {
    enquiryByStatus[row.status] = row._count._all;
    totalEnquiries += row._count._all;
  }

  const appByStatus: Record<ApplicationStatus, number> = {
    PENDING: 0,
    UNDER_REVIEW: 0,
    APPROVED: 0,
    REJECTED: 0,
    ADMITTED: 0,
  };
  let totalApplications = 0;
  for (const row of appGrouped) {
    appByStatus[row.status] = row._count._all;
    totalApplications += row._count._all;
  }

  return {
    totalEnquiries,
    totalApplications,
    pendingApplications: appByStatus.PENDING + appByStatus.UNDER_REVIEW,
    pendingReviewOnly: appByStatus.PENDING,
    underReviewApplications: appByStatus.UNDER_REVIEW,
    approvedApplications: appByStatus.APPROVED,
    rejectedApplications: appByStatus.REJECTED,
    successfulAdmissions: appByStatus.ADMITTED,
    enquiryByStatus,
    applicationByStatus: appByStatus,
  };
}

export async function listInquiries(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    search?: string;
    status?: LeadStatus;
    source?: InquirySource;
    interestedCourseId?: string;
  }
) {
  const where: Prisma.AdmissionInquiryWhereInput = {
    tenantId: auth.tenantId,
    deletedAt: null,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.source ? { source: filters.source } : {}),
    ...(filters.interestedCourseId
      ? { interestedCourseId: filters.interestedCourseId }
      : {}),
    ...(filters.search
      ? {
          OR: [
            { applicantName: { contains: filters.search, mode: "insensitive" } },
            { phone: { contains: filters.search, mode: "insensitive" } },
            { guardianName: { contains: filters.search, mode: "insensitive" } },
            { guardianPhone: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;
  const [total, items] = await Promise.all([
    prisma.admissionInquiry.count({ where }),
    prisma.admissionInquiry.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: filters.limit,
      include: {
        interestedCourse: { select: { id: true, name: true, code: true } },
        convertedStudent: {
          select: { id: true, studentCode: true, fullName: true },
        },
        assignedTo: { select: { id: true, name: true } },
        applications: {
          where: { deletedAt: null },
          select: { id: true, applicationRef: true, status: true },
          take: 1,
        },
      },
    }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

export async function getInquiryById(auth: TenantAuthContext, id: string) {
  const inquiry = await prisma.admissionInquiry.findFirst({
    where: { id, tenantId: auth.tenantId, deletedAt: null },
    include: {
      interestedCourse: { select: { id: true, name: true, code: true } },
      convertedStudent: {
        select: { id: true, studentCode: true, fullName: true },
      },
      assignedTo: { select: { id: true, name: true } },
      applications: {
        where: { deletedAt: null },
        select: { id: true, applicationRef: true, status: true },
      },
    },
  });
  if (!inquiry) {
    throw new AppError(404, "INQUIRY_NOT_FOUND", "Admission enquiry not found");
  }
  return inquiry;
}

export async function createInquiry(
  auth: TenantAuthContext,
  data: {
    applicantName: string;
    phone: string;
    email?: string | null;
    guardianName?: string | null;
    guardianPhone?: string | null;
    interestedCourseId?: string | null;
    source: InquirySource;
    status: LeadStatus;
    followUpNotes?: string | null;
    nextFollowUpDate?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    if (data.interestedCourseId) {
      await assertCourseAndOptionalBatch(tx, auth.tenantId, data.interestedCourseId);
    }

    const inquiry = await tx.admissionInquiry.create({
      data: {
        tenantId: auth.tenantId,
        applicantName: data.applicantName,
        phone: data.phone,
        email: data.email || null,
        guardianName: data.guardianName?.trim() || null,
        guardianPhone: data.guardianPhone?.trim() || null,
        interestedCourseId: data.interestedCourseId || null,
        source: data.source,
        status: data.status,
        followUpNotes: data.followUpNotes?.trim() || null,
        nextFollowUpDate: data.nextFollowUpDate
          ? toUtcDate(data.nextFollowUpDate)
          : null,
        assignedToId: auth.userId,
      },
      include: {
        interestedCourse: { select: { id: true, name: true, code: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ADMISSION_INQUIRY_CREATED",
        entityType: "AdmissionInquiry",
        entityId: inquiry.id,
        details: { applicantName: inquiry.applicantName, status: inquiry.status },
      },
      tx
    );

    return inquiry;
  });
}

export async function updateInquiry(
  auth: TenantAuthContext,
  id: string,
  data: Partial<{
    applicantName: string;
    phone: string;
    email: string | null;
    guardianName: string | null;
    guardianPhone: string | null;
    interestedCourseId: string | null;
    source: InquirySource;
    status: LeadStatus;
    followUpNotes: string | null;
    nextFollowUpDate: string | null;
  }>
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.admissionInquiry.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, "INQUIRY_NOT_FOUND", "Admission enquiry not found");
    }

    if (data.interestedCourseId) {
      await assertCourseAndOptionalBatch(tx, auth.tenantId, data.interestedCourseId);
    }

    const updated = await tx.admissionInquiry.update({
      where: { id: existing.id },
      data: {
        ...(data.applicantName !== undefined ? { applicantName: data.applicantName } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.email !== undefined ? { email: data.email || null } : {}),
        ...(data.guardianName !== undefined
          ? { guardianName: data.guardianName?.trim() || null }
          : {}),
        ...(data.guardianPhone !== undefined
          ? { guardianPhone: data.guardianPhone?.trim() || null }
          : {}),
        ...(data.interestedCourseId !== undefined
          ? { interestedCourseId: data.interestedCourseId || null }
          : {}),
        ...(data.source !== undefined ? { source: data.source } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.followUpNotes !== undefined
          ? { followUpNotes: data.followUpNotes?.trim() || null }
          : {}),
        ...(data.nextFollowUpDate !== undefined
          ? {
              nextFollowUpDate: data.nextFollowUpDate
                ? toUtcDate(data.nextFollowUpDate)
                : null,
            }
          : {}),
      },
      include: {
        interestedCourse: { select: { id: true, name: true, code: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ADMISSION_INQUIRY_UPDATED",
        entityType: "AdmissionInquiry",
        entityId: updated.id,
        details: { status: updated.status },
      },
      tx
    );

    return updated;
  });
}

export async function archiveInquiry(auth: TenantAuthContext, id: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.admissionInquiry.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, "INQUIRY_NOT_FOUND", "Admission enquiry not found");
    }

    await tx.admissionInquiry.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ADMISSION_INQUIRY_ARCHIVED",
        entityType: "AdmissionInquiry",
        entityId: existing.id,
        details: { applicantName: existing.applicantName },
      },
      tx
    );

    return { id: existing.id };
  });
}

export async function convertInquiryToApplication(
  auth: TenantAuthContext,
  inquiryId: string,
  data: {
    courseId?: string;
    preferredBatchId?: string | null;
    guardianName?: string;
    guardianPhone?: string;
    guardianRelation: string;
    address?: string | null;
    gender?: Gender | null;
    dateOfBirth?: string | null;
    decisionNotes?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const inquiry = await tx.admissionInquiry.findFirst({
      where: { id: inquiryId, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!inquiry) {
      throw new AppError(404, "INQUIRY_NOT_FOUND", "Admission enquiry not found");
    }
    if (inquiry.convertedStudentId || inquiry.status === LeadStatus.ENROLLED) {
      throw new AppError(
        400,
        "INQUIRY_ALREADY_ENROLLED",
        "This enquiry is already linked to an enrolled student"
      );
    }

    const existingApp = await tx.admissionApplication.findFirst({
      where: { tenantId: auth.tenantId, inquiryId: inquiry.id, deletedAt: null },
      select: { id: true, applicationRef: true },
    });
    if (existingApp) {
      throw new AppError(
        409,
        "APPLICATION_ALREADY_EXISTS",
        `Enquiry already converted to application ${existingApp.applicationRef}`
      );
    }

    const courseId = data.courseId || inquiry.interestedCourseId;
    if (!courseId) {
      throw new AppError(
        400,
        "COURSE_REQUIRED",
        "Select a target course before converting enquiry to application"
      );
    }
    await assertCourseAndOptionalBatch(
      tx,
      auth.tenantId,
      courseId,
      data.preferredBatchId
    );

    const guardianName = (data.guardianName || inquiry.guardianName || "").trim();
    const guardianPhone = (data.guardianPhone || inquiry.guardianPhone || "").trim();
    if (guardianName.length < 2 || guardianPhone.length < 6) {
      throw new AppError(
        400,
        "GUARDIAN_REQUIRED",
        "Guardian name and valid phone number are required to create an application"
      );
    }

    const applicationRef = await generateNextApplicationRef(tx, auth.tenantId);

    const application = await tx.admissionApplication.create({
      data: {
        tenantId: auth.tenantId,
        applicationRef,
        inquiryId: inquiry.id,
        applicantName: inquiry.applicantName,
        phone: inquiry.phone,
        email: inquiry.email,
        address: data.address?.trim() || null,
        gender: data.gender ?? null,
        dateOfBirth: data.dateOfBirth ? toUtcDate(data.dateOfBirth) : null,
        guardianName,
        guardianPhone,
        guardianRelation: data.guardianRelation,
        courseId,
        preferredBatchId: data.preferredBatchId || null,
        status: ApplicationStatus.PENDING,
        decisionNotes: data.decisionNotes?.trim() || null,
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        preferredBatch: { select: { id: true, name: true, code: true } },
      },
    });

    if (
      inquiry.status === LeadStatus.NEW ||
      inquiry.status === LeadStatus.CONTACTED
    ) {
      await tx.admissionInquiry.update({
        where: { id: inquiry.id },
        data: { status: LeadStatus.INTERESTED },
      });
    }

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ADMISSION_INQUIRY_CONVERTED",
        entityType: "AdmissionApplication",
        entityId: application.id,
        details: {
          applicationRef: application.applicationRef,
          inquiryId: inquiry.id,
        },
      },
      tx
    );

    return application;
  });
}

export async function listApplications(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    search?: string;
    status?: ApplicationStatus;
    courseId?: string;
  }
) {
  const where: Prisma.AdmissionApplicationWhereInput = {
    tenantId: auth.tenantId,
    deletedAt: null,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.courseId ? { courseId: filters.courseId } : {}),
    ...(filters.search
      ? {
          OR: [
            { applicationRef: { contains: filters.search, mode: "insensitive" } },
            { applicantName: { contains: filters.search, mode: "insensitive" } },
            { phone: { contains: filters.search, mode: "insensitive" } },
            { guardianName: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;
  const [total, items] = await Promise.all([
    prisma.admissionApplication.count({ where }),
    prisma.admissionApplication.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      skip,
      take: filters.limit,
      include: {
        course: {
          select: {
            id: true,
            name: true,
            code: true,
            admissionFee: true,
            monthlyFee: true,
          },
        },
        preferredBatch: {
          select: { id: true, name: true, code: true, maxCapacity: true },
        },
        inquiry: { select: { id: true, source: true, status: true } },
        reviewedBy: { select: { id: true, name: true } },
        convertedStudent: {
          select: { id: true, studentCode: true, fullName: true },
        },
      },
    }),
  ]);

  return {
    items: items.map((app) => ({
      ...app,
      course: {
        ...app.course,
        admissionFee: Number(app.course.admissionFee),
        monthlyFee: Number(app.course.monthlyFee),
      },
    })),
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

export async function getApplicationById(auth: TenantAuthContext, id: string) {
  const app = await prisma.admissionApplication.findFirst({
    where: { id, tenantId: auth.tenantId, deletedAt: null },
    include: {
      course: {
        select: {
          id: true,
          name: true,
          code: true,
          admissionFee: true,
          monthlyFee: true,
        },
      },
      preferredBatch: {
        select: { id: true, name: true, code: true, maxCapacity: true },
      },
      inquiry: {
        select: {
          id: true,
          source: true,
          status: true,
          followUpNotes: true,
        },
      },
      reviewedBy: { select: { id: true, name: true } },
      convertedStudent: {
        select: { id: true, studentCode: true, fullName: true },
      },
    },
  });
  if (!app) {
    throw new AppError(404, "APPLICATION_NOT_FOUND", "Admission application not found");
  }
  return {
    ...app,
    course: {
      ...app.course,
      admissionFee: Number(app.course.admissionFee),
      monthlyFee: Number(app.course.monthlyFee),
    },
  };
}

export async function createApplication(
  auth: TenantAuthContext,
  data: {
    applicantName: string;
    phone: string;
    email?: string | null;
    address?: string | null;
    gender?: Gender | null;
    dateOfBirth?: string | null;
    guardianName: string;
    guardianPhone: string;
    guardianRelation: string;
    courseId: string;
    preferredBatchId?: string | null;
    inquiryId?: string | null;
    decisionNotes?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    await assertCourseAndOptionalBatch(
      tx,
      auth.tenantId,
      data.courseId,
      data.preferredBatchId
    );

    if (data.inquiryId) {
      const inquiry = await tx.admissionInquiry.findFirst({
        where: { id: data.inquiryId, tenantId: auth.tenantId, deletedAt: null },
      });
      if (!inquiry) {
        throw new AppError(400, "INQUIRY_NOT_FOUND", "Linked enquiry does not exist");
      }
      const existingApp = await tx.admissionApplication.findFirst({
        where: {
          tenantId: auth.tenantId,
          inquiryId: data.inquiryId,
          deletedAt: null,
        },
      });
      if (existingApp) {
        throw new AppError(
          409,
          "APPLICATION_ALREADY_EXISTS",
          `Application ${existingApp.applicationRef} already exists for this enquiry`
        );
      }
    }

    const applicationRef = await generateNextApplicationRef(tx, auth.tenantId);

    const created = await tx.admissionApplication.create({
      data: {
        tenantId: auth.tenantId,
        applicationRef,
        inquiryId: data.inquiryId || null,
        applicantName: data.applicantName,
        phone: data.phone,
        email: data.email || null,
        address: data.address?.trim() || null,
        gender: data.gender ?? null,
        dateOfBirth: data.dateOfBirth ? toUtcDate(data.dateOfBirth) : null,
        guardianName: data.guardianName,
        guardianPhone: data.guardianPhone,
        guardianRelation: data.guardianRelation,
        courseId: data.courseId,
        preferredBatchId: data.preferredBatchId || null,
        status: ApplicationStatus.PENDING,
        decisionNotes: data.decisionNotes?.trim() || null,
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        preferredBatch: { select: { id: true, name: true, code: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ADMISSION_APPLICATION_CREATED",
        entityType: "AdmissionApplication",
        entityId: created.id,
        details: { applicationRef: created.applicationRef },
      },
      tx
    );

    return created;
  });
}

export async function updateApplication(
  auth: TenantAuthContext,
  id: string,
  data: Partial<{
    applicantName: string;
    phone: string;
    email: string | null;
    address: string | null;
    gender: Gender | null;
    dateOfBirth: string | null;
    guardianName: string;
    guardianPhone: string;
    guardianRelation: string;
    courseId: string;
    preferredBatchId: string | null;
    status: "PENDING" | "UNDER_REVIEW";
    decisionNotes: string | null;
  }>
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.admissionApplication.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, "APPLICATION_NOT_FOUND", "Admission application not found");
    }
    if (existing.status === ApplicationStatus.ADMITTED) {
      throw new AppError(
        400,
        "APPLICATION_ALREADY_ADMITTED",
        "Admitted applications cannot be modified"
      );
    }

    const nextCourseId = data.courseId ?? existing.courseId;
    const nextBatchId =
      data.preferredBatchId !== undefined
        ? data.preferredBatchId
        : existing.preferredBatchId;
    if (data.courseId !== undefined || data.preferredBatchId !== undefined) {
      await assertCourseAndOptionalBatch(
        tx,
        auth.tenantId,
        nextCourseId,
        nextBatchId
      );
    }

    return tx.admissionApplication.update({
      where: { id: existing.id },
      data: {
        ...(data.applicantName !== undefined ? { applicantName: data.applicantName } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.email !== undefined ? { email: data.email || null } : {}),
        ...(data.address !== undefined ? { address: data.address?.trim() || null } : {}),
        ...(data.gender !== undefined ? { gender: data.gender ?? null } : {}),
        ...(data.dateOfBirth !== undefined
          ? { dateOfBirth: data.dateOfBirth ? toUtcDate(data.dateOfBirth) : null }
          : {}),
        ...(data.guardianName !== undefined ? { guardianName: data.guardianName } : {}),
        ...(data.guardianPhone !== undefined ? { guardianPhone: data.guardianPhone } : {}),
        ...(data.guardianRelation !== undefined
          ? { guardianRelation: data.guardianRelation }
          : {}),
        ...(data.courseId !== undefined ? { courseId: data.courseId } : {}),
        ...(data.preferredBatchId !== undefined
          ? { preferredBatchId: data.preferredBatchId || null }
          : {}),
        ...(data.status !== undefined
          ? {
              status: data.status as ApplicationStatus,
              ...(data.status === "UNDER_REVIEW" ? { reviewedAt: new Date(), reviewedById: auth.userId } : {}),
            }
          : {}),
        ...(data.decisionNotes !== undefined
          ? { decisionNotes: data.decisionNotes?.trim() || null }
          : {}),
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        preferredBatch: { select: { id: true, name: true, code: true } },
      },
    });
  });
}

export async function reviewApplication(
  auth: TenantAuthContext,
  id: string,
  input: {
    decision: "UNDER_REVIEW" | "APPROVED" | "REJECTED";
    decisionNotes?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.admissionApplication.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, "APPLICATION_NOT_FOUND", "Admission application not found");
    }
    if (existing.status === ApplicationStatus.ADMITTED || existing.convertedStudentId) {
      throw new AppError(
        400,
        "APPLICATION_ALREADY_ADMITTED",
        "Admitted applications cannot change approval status"
      );
    }

    const now = new Date();
    const updated = await tx.admissionApplication.update({
      where: { id: existing.id },
      data: {
        status: input.decision as ApplicationStatus,
        reviewedById: auth.userId,
        reviewedAt: now,
        decisionNotes: input.decisionNotes?.trim() || existing.decisionNotes,
        ...(input.decision === "APPROVED"
          ? { approvedAt: now, rejectedAt: null }
          : input.decision === "REJECTED"
            ? { rejectedAt: now, approvedAt: null }
            : {}),
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        preferredBatch: { select: { id: true, name: true, code: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: `ADMISSION_APPLICATION_${input.decision}`,
        entityType: "AdmissionApplication",
        entityId: updated.id,
        details: {
          applicationRef: updated.applicationRef,
          decision: input.decision,
        },
      },
      tx
    );

    return updated;
  });
}

export async function enrollApprovedApplication(
  auth: TenantAuthContext,
  id: string,
  input: {
    primaryCourseId?: string;
    batchIds: string[];
    admissionDate?: string;
    createAdmissionFeeBill: boolean;
  }
) {
  return prisma.$transaction(async (tx) => {
    const application = await tx.admissionApplication.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!application) {
      throw new AppError(404, "APPLICATION_NOT_FOUND", "Admission application not found");
    }
    if (
      application.status === ApplicationStatus.ADMITTED ||
      application.convertedStudentId
    ) {
      throw new AppError(
        409,
        "APPLICATION_ALREADY_ADMITTED",
        "A student record has already been created for this application"
      );
    }
    if (application.status !== ApplicationStatus.APPROVED) {
      throw new AppError(
        400,
        "APPLICATION_NOT_APPROVED",
        "Only approved applications can be enrolled as students"
      );
    }

    const primaryCourseId = input.primaryCourseId || application.courseId;
    const course = await assertCourseAndOptionalBatch(
      tx,
      auth.tenantId,
      primaryCourseId
    );

    // Prevent duplicate active student creation for same phone + full name inside tenant
    const candidates = await tx.student.findMany({
      where: {
        tenantId: auth.tenantId,
        deletedAt: null,
      },
      select: { id: true, fullName: true, phone: true, studentCode: true },
    });
    const appNameNorm = normalizeText(application.applicantName);
    const appPhoneNorm = normalizePhone(application.phone);
    const duplicate = candidates.find(
      (s) =>
        normalizeText(s.fullName) === appNameNorm &&
        normalizePhone(s.phone) === appPhoneNorm
    );
    if (duplicate) {
      throw new AppError(
        409,
        "DUPLICATE_STUDENT_DETECTED",
        `An active student (${duplicate.fullName} — ${duplicate.studentCode}) already exists with the same name and phone`
      );
    }

    const effectiveBatchIds =
      input.batchIds.length > 0
        ? Array.from(new Set(input.batchIds))
        : application.preferredBatchId
          ? [application.preferredBatchId]
          : [];

    if (effectiveBatchIds.length > 0) {
      const batches = await tx.batch.findMany({
        where: {
          id: { in: effectiveBatchIds },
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
      if (batches.length !== effectiveBatchIds.length) {
        throw new AppError(
          400,
          "BATCH_NOT_FOUND",
          "One or more selected batches are invalid"
        );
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

    const studentCode = await generateNextStudentCode(tx, auth.tenantId);
    const admissionDateObj = input.admissionDate
      ? toUtcDate(input.admissionDate)
      : new Date(
          Date.UTC(
            new Date().getUTCFullYear(),
            new Date().getUTCMonth(),
            new Date().getUTCDate()
          )
        );

    const student = await tx.student.create({
      data: {
        tenantId: auth.tenantId,
        studentCode,
        fullName: application.applicantName,
        phone: application.phone,
        email: application.email,
        address: application.address,
        dateOfBirth: application.dateOfBirth,
        gender: application.gender,
        guardianName: application.guardianName,
        guardianPhone: application.guardianPhone,
        guardianRelation: application.guardianRelation,
        admissionDate: admissionDateObj,
        primaryCourseId,
        status: StudentStatus.ACTIVE,
      },
    });

    if (effectiveBatchIds.length > 0) {
      await tx.studentBatch.createMany({
        data: effectiveBatchIds.map((batchId) => ({
          tenantId: auth.tenantId,
          studentId: student.id,
          batchId,
          status: EnrollmentStatus.ACTIVE,
          notes: `Enrolled from admission ${application.applicationRef}`,
        })),
      });
    }

    const now = new Date();
    const updatedApplication = await tx.admissionApplication.update({
      where: { id: application.id },
      data: {
        status: ApplicationStatus.ADMITTED,
        convertedStudentId: student.id,
        admittedAt: now,
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        convertedStudent: {
          select: { id: true, studentCode: true, fullName: true },
        },
      },
    });

    if (application.inquiryId) {
      await tx.admissionInquiry.update({
        where: { id: application.inquiryId },
        data: {
          status: LeadStatus.ENROLLED,
          convertedStudentId: student.id,
        },
      });
    }

    let createdFeeRecord: { id: string; amountDue: number } | null = null;
    if (input.createAdmissionFeeBill) {
      const billingMonth = admissionDateObj.getUTCMonth() + 1;
      const billingYear = admissionDateObj.getUTCFullYear();
      const totalInitial = Number(course.admissionFee) + Number(course.monthlyFee);
      if (totalInitial > 0) {
        const tenant = await tx.tenant.findUnique({
          where: { id: auth.tenantId },
          select: { websiteConfig: true },
        });
        const cfg =
          tenant?.websiteConfig && typeof tenant.websiteConfig === "object"
            ? (tenant.websiteConfig as Record<string, unknown>)
            : {};
        const rawDueDay =
          typeof cfg.defaultFeeDueDay === "number" ? cfg.defaultFeeDueDay : 10;
        const dueDay = Math.min(28, Math.max(1, Math.trunc(rawDueDay)));
        const dueDate = new Date(
          Date.UTC(billingYear, billingMonth - 1, dueDay)
        );

        const existingBill = await tx.feeRecord.findUnique({
          where: {
            tenantId_studentId_courseId_billingMonth_billingYear: {
              tenantId: auth.tenantId,
              studentId: student.id,
              courseId: primaryCourseId,
              billingMonth,
              billingYear,
            },
          },
        });
        if (!existingBill) {
          const bill = await tx.feeRecord.create({
            data: {
              tenantId: auth.tenantId,
              studentId: student.id,
              courseId: primaryCourseId,
              billingMonth,
              billingYear,
              amountDue: totalInitial,
              dueDate,
              status: FeeStatus.UNPAID,
              notes: `Admission & initial monthly fee (${application.applicationRef})`,
            },
          });
          createdFeeRecord = {
            id: bill.id,
            amountDue: Number(bill.amountDue),
          };
        }
      }
    }

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ADMISSION_STUDENT_ENROLLED",
        entityType: "AdmissionApplication",
        entityId: application.id,
        details: {
          applicationRef: application.applicationRef,
          studentId: student.id,
          studentCode: student.studentCode,
          batchIds: effectiveBatchIds,
          createdFeeRecordId: createdFeeRecord?.id ?? null,
        },
      },
      tx
    );

    return {
      application: updatedApplication,
      student,
      enrolledBatchCount: effectiveBatchIds.length,
      createdFeeRecord,
    };
  });
}

export async function archiveApplication(auth: TenantAuthContext, id: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.admissionApplication.findFirst({
      where: { id, tenantId: auth.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new AppError(404, "APPLICATION_NOT_FOUND", "Admission application not found");
    }
    if (existing.status === ApplicationStatus.ADMITTED) {
      throw new AppError(
        400,
        "APPLICATION_ALREADY_ADMITTED",
        "Cannot archive an already admitted application"
      );
    }

    await tx.admissionApplication.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "ADMISSION_APPLICATION_ARCHIVED",
        entityType: "AdmissionApplication",
        entityId: existing.id,
        details: { applicationRef: existing.applicationRef },
      },
      tx
    );

    return { id: existing.id };
  });
}
