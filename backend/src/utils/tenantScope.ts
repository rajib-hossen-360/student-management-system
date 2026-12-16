import { prisma } from "../config/prisma.js";
import { EnrollmentStatus, UserRole } from "../generated/prisma/client.js";
import type { TenantAuthContext } from "../types/express.js";
import { AppError } from "./errors.js";

export function getTenantAuth(req: { auth?: unknown }): TenantAuthContext {
  const auth = req.auth as TenantAuthContext | undefined;
  if (!auth || !auth.tenantId || auth.role === UserRole.SUPER_ADMIN) {
    throw new AppError(403, "TENANT_CONTEXT_REQUIRED", "Valid tenant context is required");
  }
  return auth;
}

export async function getTeacherAssignedBatchIds(
  tenantId: string,
  teacherId: string
): Promise<string[]> {
  const [directBatches, routineBatches] = await Promise.all([
    prisma.batch.findMany({
      where: { tenantId, teacherId, deletedAt: null },
      select: { id: true },
    }),
    prisma.classRoutine.findMany({
      where: { tenantId, teacherId, batch: { deletedAt: null } },
      select: { batchId: true },
    }),
  ]);

  const ids = new Set<string>();
  for (const b of directBatches) ids.add(b.id);
  for (const r of routineBatches) ids.add(r.batchId);
  return Array.from(ids);
}

export async function getGuardianLinkedStudentIds(
  tenantId: string,
  guardianUserId: string
): Promise<string[]> {
  const links = await prisma.guardianStudent.findMany({
    where: {
      tenantId,
      guardianUserId,
      student: { deletedAt: null },
    },
    select: { studentId: true },
    orderBy: [{ isPrimary: "desc" }, { student: { studentCode: "asc" } }],
  });
  return links.map((l) => l.studentId);
}

export async function getAllowedStudentIdsForRole(
  auth: TenantAuthContext
): Promise<string[] | null> {
  if (auth.role === UserRole.CENTER_OWNER || auth.role === UserRole.ADMIN_STAFF) {
    return null; // Full tenant access
  }

  if (auth.role === UserRole.STUDENT) {
    return auth.studentId ? [auth.studentId] : [];
  }

  if (auth.role === UserRole.GUARDIAN) {
    return getGuardianLinkedStudentIds(auth.tenantId, auth.userId);
  }

  if (auth.role === UserRole.TEACHER) {
    if (!auth.teacherId) return [];
    const batchIds = await getTeacherAssignedBatchIds(auth.tenantId, auth.teacherId);
    if (batchIds.length === 0) return [];
    const enrollments = await prisma.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        batchId: { in: batchIds },
        status: EnrollmentStatus.ACTIVE,
        student: { deletedAt: null },
      },
      select: { studentId: true },
    });
    return Array.from(new Set(enrollments.map((e) => e.studentId)));
  }

  return [];
}

export async function getAllowedBatchIdsForRole(
  auth: TenantAuthContext
): Promise<string[] | null> {
  if (auth.role === UserRole.CENTER_OWNER || auth.role === UserRole.ADMIN_STAFF) {
    return null; // Full tenant access
  }

  if (auth.role === UserRole.TEACHER) {
    return auth.teacherId
      ? getTeacherAssignedBatchIds(auth.tenantId, auth.teacherId)
      : [];
  }

  if (auth.role === UserRole.STUDENT) {
    if (!auth.studentId) return [];
    const enrollments = await prisma.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        studentId: auth.studentId,
        status: EnrollmentStatus.ACTIVE,
        batch: { deletedAt: null },
      },
      select: { batchId: true },
    });
    return enrollments.map((e) => e.batchId);
  }

  if (auth.role === UserRole.GUARDIAN) {
    const studentIds = await getGuardianLinkedStudentIds(auth.tenantId, auth.userId);
    if (studentIds.length === 0) return [];
    const enrollments = await prisma.studentBatch.findMany({
      where: {
        tenantId: auth.tenantId,
        studentId: { in: studentIds },
        status: EnrollmentStatus.ACTIVE,
        batch: { deletedAt: null },
      },
      select: { batchId: true },
    });
    return Array.from(new Set(enrollments.map((e) => e.batchId)));
  }

  return [];
}

export async function assertStudentAccess(
  auth: TenantAuthContext,
  studentId: string
): Promise<void> {
  const student = await prisma.student.findFirst({
    where: { id: studentId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true },
  });
  if (!student) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found");
  }

  const allowedIds = await getAllowedStudentIdsForRole(auth);
  if (allowedIds !== null && !allowedIds.includes(studentId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to access this student's records"
    );
  }
}

export async function assertBatchAccess(
  auth: TenantAuthContext,
  batchId: string
): Promise<void> {
  const batch = await prisma.batch.findFirst({
    where: { id: batchId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true },
  });
  if (!batch) {
    throw new AppError(404, "BATCH_NOT_FOUND", "Batch not found");
  }

  const allowedIds = await getAllowedBatchIdsForRole(auth);
  if (allowedIds !== null && !allowedIds.includes(batchId)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to access this batch"
    );
  }
}
