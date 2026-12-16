import "dotenv/config";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pgPool, prisma } from "../src/config/prisma.js";
import {
  AttendanceStatus,
  EnrollmentStatus,
  Gender,
  StudentStatus,
  UserRole,
} from "../src/generated/prisma/client.js";

const app = createApp();
const DEMO_PASS = process.env.DEMO_USER_PASSWORD || "Demo@2026!";

describe("Guardian Portal Student-Switching & Scoped Summary", () => {
  let tenantId = "";
  let guardianUserId = "";
  let guardianToken = "";
  let staffUserId = "";

  let batchAId = "";
  let batchBId = "";
  let student1Id = "";
  let student2Id = "";
  let unlinkedStudentId = "";

  // Isolated cross-tenant entities
  let tenantBId = "";
  let tenantBCourseId = "";
  let tenantBStudentId = "";
  const tenantBSlug = "guardian-switch-iso-tenant";
  const guardianEmail = "guardian-switch-test@brightfuture.demo";

  beforeAll(async () => {
    const ownerLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "owner@brightfuture.demo", password: DEMO_PASS });
    expect(ownerLogin.status).toBe(200);
    tenantId = ownerLogin.body.data.user.tenantId;
    staffUserId = ownerLogin.body.data.user.id;

    const [sscCourse, hscCourse, batchA, batchB, unlinked] = await Promise.all([
      prisma.course.findFirstOrThrow({
        where: { tenantId, code: "SSC-SCI-2026" },
      }),
      prisma.course.findFirstOrThrow({
        where: { tenantId, code: "HSC-SCI-2026" },
      }),
      prisma.batch.findFirstOrThrow({
        where: { tenantId, code: "SSC-MOR-A" },
      }),
      prisma.batch.findFirstOrThrow({
        where: { tenantId, code: "HSC-MOR-A" },
      }),
      prisma.student.findFirstOrThrow({
        where: { tenantId, studentCode: "BFCC-2026-0025" },
      }),
    ]);

    batchAId = batchA.id;
    batchBId = batchB.id;
    unlinkedStudentId = unlinked.id;

    const passwordHash = await bcrypt.hash(DEMO_PASS, 10);
    const guardianUser = await prisma.user.upsert({
      where: { email: guardianEmail },
      update: { tenantId, passwordHash, isActive: true, role: UserRole.GUARDIAN },
      create: {
        tenantId,
        name: "Test Switch Guardian",
        email: guardianEmail,
        passwordHash,
        role: UserRole.GUARDIAN,
        isActive: true,
      },
    });
    guardianUserId = guardianUser.id;

    const s1 = await prisma.student.upsert({
      where: {
        tenantId_studentCode: { tenantId, studentCode: "GSW-2026-0001" },
      },
      update: { deletedAt: null, primaryCourseId: sscCourse.id },
      create: {
        tenantId,
        studentCode: "GSW-2026-0001",
        fullName: "Guardian Switch Child One",
        phone: "+8801799000101",
        gender: Gender.MALE,
        guardianName: "Test Switch Guardian",
        guardianPhone: "+8801799000100",
        guardianRelation: "Father",
        admissionDate: new Date("2026-01-10T00:00:00.000Z"),
        primaryCourseId: sscCourse.id,
        status: StudentStatus.ACTIVE,
      },
    });
    student1Id = s1.id;

    const s2 = await prisma.student.upsert({
      where: {
        tenantId_studentCode: { tenantId, studentCode: "GSW-2026-0002" },
      },
      update: { deletedAt: null, primaryCourseId: hscCourse.id },
      create: {
        tenantId,
        studentCode: "GSW-2026-0002",
        fullName: "Guardian Switch Child Two",
        phone: "+8801799000102",
        gender: Gender.FEMALE,
        guardianName: "Test Switch Guardian",
        guardianPhone: "+8801799000100",
        guardianRelation: "Father",
        admissionDate: new Date("2026-01-12T00:00:00.000Z"),
        primaryCourseId: hscCourse.id,
        status: StudentStatus.ACTIVE,
      },
    });
    student2Id = s2.id;

    await prisma.guardianStudent.deleteMany({
      where: { tenantId, guardianUserId },
    });
    await prisma.guardianStudent.createMany({
      data: [
        { tenantId, guardianUserId, studentId: student1Id, relationship: "Father", isPrimary: true },
        { tenantId, guardianUserId, studentId: student2Id, relationship: "Father", isPrimary: false },
      ],
    });

    // Clear any leftover test enrollments/attendance before seeding deterministic test records
    await prisma.attendance.deleteMany({
      where: { tenantId, studentId: { in: [student1Id, student2Id] } },
    });
    await prisma.studentBatch.deleteMany({
      where: { tenantId, studentId: { in: [student1Id, student2Id] } },
    });

    // Child 1: 1 batch (SSC-MOR-A), 4 attendance records => 3 PRESENT, 1 LATE, 0 ABSENT (100%)
    await prisma.studentBatch.create({
      data: {
        tenantId,
        studentId: student1Id,
        batchId: batchAId,
        enrolledAt: new Date("2026-01-10T00:00:00.000Z"),
        status: EnrollmentStatus.ACTIVE,
      },
    });
    await prisma.attendance.createMany({
      data: [
        { tenantId, studentId: student1Id, batchId: batchAId, date: new Date("2026-12-01T00:00:00.000Z"), status: AttendanceStatus.PRESENT, markedById: staffUserId },
        { tenantId, studentId: student1Id, batchId: batchAId, date: new Date("2026-12-02T00:00:00.000Z"), status: AttendanceStatus.PRESENT, markedById: staffUserId },
        { tenantId, studentId: student1Id, batchId: batchAId, date: new Date("2026-12-03T00:00:00.000Z"), status: AttendanceStatus.PRESENT, markedById: staffUserId },
        { tenantId, studentId: student1Id, batchId: batchAId, date: new Date("2026-12-04T00:00:00.000Z"), status: AttendanceStatus.LATE, markedById: staffUserId },
      ],
    });

    // Child 2: 2 batches (SSC-MOR-A & HSC-MOR-A), 5 attendance records => 2 PRESENT, 1 LATE, 2 ABSENT (60%)
    await prisma.studentBatch.createMany({
      data: [
        { tenantId, studentId: student2Id, batchId: batchAId, enrolledAt: new Date("2026-01-12T00:00:00.000Z"), status: EnrollmentStatus.ACTIVE },
        { tenantId, studentId: student2Id, batchId: batchBId, enrolledAt: new Date("2026-01-12T00:00:00.000Z"), status: EnrollmentStatus.ACTIVE },
      ],
    });
    await prisma.attendance.createMany({
      data: [
        { tenantId, studentId: student2Id, batchId: batchAId, date: new Date("2026-12-01T00:00:00.000Z"), status: AttendanceStatus.PRESENT, markedById: staffUserId },
        { tenantId, studentId: student2Id, batchId: batchAId, date: new Date("2026-12-02T00:00:00.000Z"), status: AttendanceStatus.LATE, markedById: staffUserId },
        { tenantId, studentId: student2Id, batchId: batchAId, date: new Date("2026-12-03T00:00:00.000Z"), status: AttendanceStatus.ABSENT, markedById: staffUserId },
        { tenantId, studentId: student2Id, batchId: batchBId, date: new Date("2026-12-04T00:00:00.000Z"), status: AttendanceStatus.PRESENT, markedById: staffUserId },
        { tenantId, studentId: student2Id, batchId: batchBId, date: new Date("2026-12-05T00:00:00.000Z"), status: AttendanceStatus.ABSENT, markedById: staffUserId },
      ],
    });

    // Cross-tenant student for tenant isolation test
    const tB = await prisma.tenant.upsert({
      where: { slug: tenantBSlug },
      update: { isActive: true },
      create: { name: "Guardian Switch Isolation Tenant", slug: tenantBSlug },
    });
    tenantBId = tB.id;
    const cB = await prisma.course.upsert({
      where: { tenantId_code: { tenantId: tenantBId, code: "GSW-ISO-C" } },
      update: {},
      create: {
        tenantId: tenantBId,
        code: "GSW-ISO-C",
        name: "Isolation Course",
        category: "SSC",
        monthlyFee: 1000,
        admissionFee: 500,
      },
    });
    tenantBCourseId = cB.id;
    const sB = await prisma.student.upsert({
      where: { tenantId_studentCode: { tenantId: tenantBId, studentCode: "GSW-ISO-01" } },
      update: {},
      create: {
        tenantId: tenantBId,
        studentCode: "GSW-ISO-01",
        fullName: "Other Tenant Student",
        phone: "+8801799000999",
        gender: Gender.MALE,
        guardianName: "Other Guardian",
        guardianPhone: "+8801799000998",
        guardianRelation: "Father",
        admissionDate: new Date("2026-01-15T00:00:00.000Z"),
        primaryCourseId: tenantBCourseId,
        status: StudentStatus.ACTIVE,
      },
    });
    tenantBStudentId = sB.id;

    const gLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: guardianEmail, password: DEMO_PASS });
    expect(gLogin.status).toBe(200);
    expect(gLogin.body.data.user.linkedStudents).toHaveLength(2);
    guardianToken = gLogin.body.data.token;
  });

  afterAll(async () => {
    if (tenantId) {
      await prisma.attendance.deleteMany({
        where: { tenantId, studentId: { in: [student1Id, student2Id].filter(Boolean) } },
      });
      await prisma.studentBatch.deleteMany({
        where: { tenantId, studentId: { in: [student1Id, student2Id].filter(Boolean) } },
      });
      if (guardianUserId) {
        await prisma.guardianStudent.deleteMany({
          where: { tenantId, guardianUserId },
        });
      }
      await prisma.student.deleteMany({
        where: { tenantId, id: { in: [student1Id, student2Id].filter(Boolean) } },
      });
      if (guardianUserId) {
        await prisma.auditLog.deleteMany({ where: { userId: guardianUserId } });
        await prisma.user.deleteMany({ where: { id: guardianUserId } });
      }
    }
    if (tenantBId) {
      await prisma.student.deleteMany({ where: { tenantId: tenantBId } });
      await prisma.course.deleteMany({ where: { tenantId: tenantBId } });
      await prisma.tenant.deleteMany({ where: { id: tenantBId } });
    }
    await prisma.$disconnect();
    await pgPool.end();
  });

  it("switches dashboard overview cleanly between two linked students with distinct attendance counts and enrolled batches", async () => {
    // 1. Initial load defaults to first linked student (Child One)
    const firstRes = await request(app)
      .get("/api/v1/dashboard/overview")
      .set("Authorization", `Bearer ${guardianToken}`);
    expect(firstRes.status).toBe(200);
    expect(firstRes.body.data.role).toBe("GUARDIAN");
    expect(firstRes.body.data.summary.linkedStudentsCount).toBe(2);
    expect(firstRes.body.data.selectedStudentId).toBe(student1Id);
    expect(firstRes.body.data.selectedStudent.student.id).toBe(student1Id);
    expect(firstRes.body.data.selectedStudent.attendanceSummary).toEqual({
      present: 3,
      absent: 0,
      late: 1,
      total: 4,
      rate: 100,
    });
    expect(firstRes.body.data.selectedStudent.batches).toHaveLength(1);
    expect(firstRes.body.data.selectedStudent.batches[0].code).toBe("SSC-MOR-A");

    // 2. Switch to Child Two
    const secondRes = await request(app)
      .get(`/api/v1/dashboard/overview?studentId=${student2Id}`)
      .set("Authorization", `Bearer ${guardianToken}`);
    expect(secondRes.status).toBe(200);
    expect(secondRes.body.data.selectedStudentId).toBe(student2Id);
    expect(secondRes.body.data.selectedStudent.student.id).toBe(student2Id);
    expect(secondRes.body.data.selectedStudent.attendanceSummary).toEqual({
      present: 2,
      absent: 2,
      late: 1,
      total: 5,
      rate: 60,
    });
    const childTwoBatchCodes = secondRes.body.data.selectedStudent.batches
      .map((b: { code: string }) => b.code)
      .sort();
    expect(childTwoBatchCodes).toEqual(["HSC-MOR-A", "SSC-MOR-A"]);

    // 3. Switch back to Child One and ensure no stale Child Two state remains
    const backRes = await request(app)
      .get(`/api/v1/dashboard/overview?studentId=${student1Id}`)
      .set("Authorization", `Bearer ${guardianToken}`);
    expect(backRes.status).toBe(200);
    expect(backRes.body.data.selectedStudentId).toBe(student1Id);
    expect(backRes.body.data.selectedStudent.attendanceSummary).toEqual({
      present: 3,
      absent: 0,
      late: 1,
      total: 4,
      rate: 100,
    });
    expect(backRes.body.data.selectedStudent.batches.map((b: { code: string }) => b.code)).toEqual([
      "SSC-MOR-A",
    ]);
  });

  it("blocks access to unlinked same-tenant students and cross-tenant students on /dashboard/overview", async () => {
    const unlinkedRes = await request(app)
      .get(`/api/v1/dashboard/overview?studentId=${unlinkedStudentId}`)
      .set("Authorization", `Bearer ${guardianToken}`);
    expect(unlinkedRes.status).toBe(403);

    const crossTenantRes = await request(app)
      .get(`/api/v1/dashboard/overview?studentId=${tenantBStudentId}`)
      .set("Authorization", `Bearer ${guardianToken}`);
    expect(crossTenantRes.status).toBe(403);
  });

  it("filters attendance report per selected linked student and denies unlinked students", async () => {
    const [r1, r2, denied] = await Promise.all([
      request(app)
        .get(`/api/v1/attendance/report?studentId=${student1Id}`)
        .set("Authorization", `Bearer ${guardianToken}`),
      request(app)
        .get(`/api/v1/attendance/report?studentId=${student2Id}`)
        .set("Authorization", `Bearer ${guardianToken}`),
      request(app)
        .get(`/api/v1/attendance/report?studentId=${unlinkedStudentId}`)
        .set("Authorization", `Bearer ${guardianToken}`),
    ]);

    expect(r1.status).toBe(200);
    expect(r1.body.data.overall).toEqual({
      present: 3,
      absent: 0,
      late: 1,
      totalRecords: 4,
      rate: 100,
    });

    expect(r2.status).toBe(200);
    expect(r2.body.data.overall).toEqual({
      present: 2,
      absent: 2,
      late: 1,
      totalRecords: 5,
      rate: 60,
    });

    expect(denied.status).toBe(403);
  });
});
