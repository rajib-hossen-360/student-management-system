import "dotenv/config";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pgPool, prisma } from "../src/config/prisma.js";
import { UserRole } from "../src/generated/prisma/client.js";

const app = createApp();
const DEMO_PASS = process.env.DEMO_USER_PASSWORD || "Demo@2026!";

async function loginAs(email: string, password = DEMO_PASS) {
  return request(app).post("/api/v1/auth/login").send({ email, password });
}

describe("Phase 4: Core Coaching Management Modules", () => {
  let ownerToken = "";
  let staffToken = "";
  let teacherToken = "";
  let studentToken = "";
  let guardianToken = "";

  let tenantId = "";
  let existingCourseId = "";
  let existingBatchId = "";
  let unassignedBatchId = "";
  let guardianUserId = "";

  // Ephemeral second tenant for isolation tests
  let tenantBId = "";
  let tenantBOwnerToken = "";
  const tenantBSlug = "phase4-iso-test";

  // Track created IDs for clean teardown without touching seeded data
  const createdCourseIds: string[] = [];
  const createdTeacherIds: string[] = [];
  const createdBatchIds: string[] = [];
  const createdStudentIds: string[] = [];
  const createdNoticeIds: string[] = [];
  const createdFeeRecordIds: string[] = [];

  beforeAll(async () => {
    const [ownerRes, staffRes, teacherRes, studentRes, guardianRes] =
      await Promise.all([
        loginAs("owner@brightfuture.demo"),
        loginAs("staff@brightfuture.demo"),
        loginAs("teacher@brightfuture.demo"),
        loginAs("student@brightfuture.demo"),
        loginAs("guardian@brightfuture.demo"),
      ]);

    ownerToken = ownerRes.body.data.token;
    staffToken = staffRes.body.data.token;
    teacherToken = teacherRes.body.data.token;
    studentToken = studentRes.body.data.token;
    guardianToken = guardianRes.body.data.token;

    tenantId = ownerRes.body.data.user.tenantId;
    guardianUserId = guardianRes.body.data.user.id;

    const course = await prisma.course.findFirstOrThrow({
      where: { tenantId, code: "SSC-SCI-2026" },
    });
    existingCourseId = course.id;

    const assignedBatch = await prisma.batch.findFirstOrThrow({
      where: { tenantId, code: "HSC-MOR-A" },
    });
    existingBatchId = assignedBatch.id;

    const otherBatch = await prisma.batch.findFirstOrThrow({
      where: { tenantId, code: "SSC-MOR-A" },
    });
    unassignedBatchId = otherBatch.id;

    // Setup ephemeral second tenant
    const existingB = await prisma.tenant.findUnique({
      where: { slug: tenantBSlug },
    });
    const tB =
      existingB ??
      (await prisma.tenant.create({
        data: { name: "Phase 4 Isolation Center", slug: tenantBSlug },
      }));
    tenantBId = tB.id;

    const passwordHash = await bcrypt.hash(DEMO_PASS, 10);
    await prisma.user.upsert({
      where: { email: "owner@phase4-iso.local" },
      update: { tenantId: tenantBId, passwordHash, isActive: true },
      create: {
        tenantId: tenantBId,
        name: "Phase4 TenantB Owner",
        email: "owner@phase4-iso.local",
        passwordHash,
        role: UserRole.CENTER_OWNER,
      },
    });

    const loginB = await loginAs("owner@phase4-iso.local");
    tenantBOwnerToken = loginB.body.data.token;
  });

  afterAll(async () => {
    // Clean up only Phase 4 test records
    if (createdFeeRecordIds.length > 0) {
      await prisma.feePayment.deleteMany({
        where: { feeRecordId: { in: createdFeeRecordIds } },
      });
      await prisma.feeRecord.deleteMany({
        where: { id: { in: createdFeeRecordIds } },
      });
    }
    if (createdStudentIds.length > 0) {
      await prisma.attendance.deleteMany({
        where: { studentId: { in: createdStudentIds } },
      });
      await prisma.guardianStudent.deleteMany({
        where: { studentId: { in: createdStudentIds } },
      });
      await prisma.studentBatch.deleteMany({
        where: { studentId: { in: createdStudentIds } },
      });
      await prisma.feePayment.deleteMany({
        where: { studentId: { in: createdStudentIds } },
      });
      await prisma.feeRecord.deleteMany({
        where: { studentId: { in: createdStudentIds } },
      });
      await prisma.student.deleteMany({
        where: { id: { in: createdStudentIds } },
      });
    }
    if (createdBatchIds.length > 0) {
      await prisma.attendance.deleteMany({
        where: { batchId: { in: createdBatchIds } },
      });
      await prisma.studentBatch.deleteMany({
        where: { batchId: { in: createdBatchIds } },
      });
      await prisma.classRoutine.deleteMany({
        where: { batchId: { in: createdBatchIds } },
      });
      await prisma.batch.deleteMany({
        where: { id: { in: createdBatchIds } },
      });
    }
    if (createdTeacherIds.length > 0) {
      await prisma.teacher.deleteMany({
        where: { id: { in: createdTeacherIds } },
      });
    }
    if (createdCourseIds.length > 0) {
      await prisma.course.deleteMany({
        where: { id: { in: createdCourseIds } },
      });
    }
    if (createdNoticeIds.length > 0) {
      await prisma.notice.deleteMany({
        where: { id: { in: createdNoticeIds } },
      });
    }
    await prisma.auditLog.deleteMany({
      where: {
        entityId: {
          in: [
            ...createdCourseIds,
            ...createdTeacherIds,
            ...createdBatchIds,
            ...createdStudentIds,
            ...createdNoticeIds,
            ...createdFeeRecordIds,
          ],
        },
      },
    });
    if (tenantBId) {
      await prisma.auditLog.deleteMany({ where: { tenantId: tenantBId } });
      await prisma.user.deleteMany({ where: { tenantId: tenantBId } });
      await prisma.tenant.deleteMany({ where: { id: tenantBId } });
    }
    await prisma.$disconnect();
    await pgPool.end();
  });

  describe("Course, Teacher & Batch CRUD + Routine Validation", () => {
    let testCourseId = "";
    let testTeacherId = "";
    let testBatchId = "";

    it("enforces RBAC on Course creation and performs full Course CRUD + soft delete", async () => {
      // ADMIN_STAFF cannot create courses
      const denied = await request(app)
        .post("/api/v1/courses")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          code: "TEST-DENY",
          name: "Denied Course",
          category: "Academic",
          durationMonths: 6,
          monthlyFee: 2000,
          admissionFee: 500,
        });
      expect(denied.status).toBe(403);

      const createRes = await request(app)
        .post("/api/v1/courses")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          code: "TEST-PHY-26",
          name: "Test Physics Crash Course",
          category: "Special Prep",
          description: "Phase 4 automated test course",
          durationMonths: 4,
          monthlyFee: 1800,
          admissionFee: 500,
        });
      expect(createRes.status).toBe(201);
      testCourseId = createRes.body.data.id;
      createdCourseIds.push(testCourseId);

      const updateRes = await request(app)
        .patch(`/api/v1/courses/${testCourseId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ monthlyFee: 2100 });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.monthlyFee).toBe(2100);

      const detailRes = await request(app)
        .get(`/api/v1/courses/${testCourseId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.data.code).toBe("TEST-PHY-26");
    });

    it("creates, updates, and soft-deletes a Teacher with auto Employee ID", async () => {
      const denied = await request(app)
        .post("/api/v1/teachers")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          fullName: "Unauthorized Teacher",
          phone: "+8801700009999",
          qualification: "MSc",
          subjects: ["Math"],
        });
      expect(denied.status).toBe(403);

      const createRes = await request(app)
        .post("/api/v1/teachers")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          fullName: "Prof. Test Faculty",
          phone: "+8801712999888",
          email: "test.faculty@brightfuture.demo",
          qualification: "M.Sc. Physics",
          subjects: ["Physics", "Math"],
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.data.employeeCode).toMatch(/^TCH-\d{3}$/);
      testTeacherId = createRes.body.data.id;
      createdTeacherIds.push(testTeacherId);

      const patchRes = await request(app)
        .patch(`/api/v1/teachers/${testTeacherId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ status: "ON_LEAVE" });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data.status).toBe("ON_LEAVE");
    });

    it("creates a Batch, validates Class Routine overlaps, and supports soft deletion", async () => {
      const batchRes = await request(app)
        .post("/api/v1/batches")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          name: "Test Physics Batch X",
          courseId: testCourseId,
          teacherId: testTeacherId,
          scheduleDays: "Sat, Mon",
          startTime: "16:00",
          endTime: "17:30",
          room: "Room 404",
          maxCapacity: 20,
        });
      expect(batchRes.status).toBe(201);
      expect(batchRes.body.data.code).toMatch(/^BCH-\d{3}$/);
      testBatchId = batchRes.body.data.id;
      createdBatchIds.push(testBatchId);

      // Invalid routine: overlapping slots on same day
      const overlapRes = await request(app)
        .put(`/api/v1/batches/${testBatchId}/routine`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          entries: [
            {
              dayOfWeek: "SATURDAY",
              startTime: "16:00",
              endTime: "17:00",
              subject: "Physics",
              teacherId: testTeacherId,
              room: "Room 404",
            },
            {
              dayOfWeek: "SATURDAY",
              startTime: "16:30",
              endTime: "17:30",
              subject: "Math",
              teacherId: testTeacherId,
              room: "Room 404",
            },
          ],
        });
      expect(overlapRes.status).toBe(400);
      expect(overlapRes.body.error.code).toBe("ROUTINE_OVERLAP");

      // Valid routine
      const validRoutine = await request(app)
        .put(`/api/v1/batches/${testBatchId}/routine`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          entries: [
            {
              dayOfWeek: "SATURDAY",
              startTime: "16:00",
              endTime: "17:30",
              subject: "Physics",
              teacherId: testTeacherId,
              room: "Room 404",
            },
          ],
        });
      expect(validRoutine.status).toBe(200);
      expect(validRoutine.body.data).toHaveLength(1);

      // Soft delete batch, teacher, and course
      const delBatch = await request(app)
        .delete(`/api/v1/batches/${testBatchId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(delBatch.status).toBe(200);

      const delTeacher = await request(app)
        .delete(`/api/v1/teachers/${testTeacherId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(delTeacher.status).toBe(200);

      const delCourse = await request(app)
        .delete(`/api/v1/courses/${testCourseId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(delCourse.status).toBe(200);

      // Soft-deleted records must not appear in list/detail
      const afterCourse = await request(app)
        .get(`/api/v1/courses/${testCourseId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(afterCourse.status).toBe(404);
    });
  });

  describe("Student CRUD, Multi-Batch Enrollment, Attendance & Financial Ledger", () => {
    let testStudentId = "";
    let testFeeRecordId = "";
    let testPaymentId = "";

    it("registers a Student with auto ID, multi-batch enrollment, and guardian linking", async () => {
      const createRes = await request(app)
        .post("/api/v1/students")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          fullName: "Test Phase4 Student",
          phone: "+8801815999000",
          email: "phase4.student@brightfuture.demo",
          guardianName: "Kamrul Hasan Rahman",
          guardianPhone: "+8801715000001",
          guardianRelation: "Father",
          primaryCourseId: existingCourseId,
          batchIds: [unassignedBatchId],
          guardianUserId,
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.data.studentCode).toMatch(/^BFCC-\d{4}-\d{4}$/);
      testStudentId = createRes.body.data.id;
      createdStudentIds.push(testStudentId);

      // Enroll into second batch (multi-batch enrollment)
      const secondEnroll = await request(app)
        .post(`/api/v1/students/${testStudentId}/batches`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({ batchId: existingBatchId, notes: "Dual batch test" });
      expect(secondEnroll.status).toBe(201);

      const profileRes = await request(app)
        .get(`/api/v1/students/${testStudentId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(profileRes.status).toBe(200);
      expect(profileRes.body.data.studentBatches).toHaveLength(2);
      expect(profileRes.body.data.guardianLinks).toHaveLength(1);
    });

    it("marks Attendance, prevents duplicate create_only, and enforces Teacher batch scope", async () => {
      const testDate = "2026-12-20";

      // Teacher CANNOT mark attendance for unassigned batch
      const teacherDenied = await request(app)
        .post("/api/v1/attendance/bulk")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          batchId: unassignedBatchId,
          date: testDate,
          records: [{ studentId: testStudentId, status: "PRESENT" }],
        });
      expect(teacherDenied.status).toBe(403);

      // Teacher CAN mark attendance for assigned batch (existingBatchId)
      const markOk = await request(app)
        .post("/api/v1/attendance/bulk")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          batchId: existingBatchId,
          date: testDate,
          mode: "create_only",
          records: [{ studentId: testStudentId, status: "PRESENT" }],
        });
      expect(markOk.status).toBe(200);

      // Duplicate create_only rejected with 409
      const dupCreate = await request(app)
        .post("/api/v1/attendance/bulk")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          batchId: existingBatchId,
          date: testDate,
          mode: "create_only",
          records: [{ studentId: testStudentId, status: "ABSENT" }],
        });
      expect(dupCreate.status).toBe(409);

      // Upsert update succeeds cleanly
      const upsertUpdate = await request(app)
        .post("/api/v1/attendance/bulk")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          batchId: existingBatchId,
          date: testDate,
          mode: "upsert",
          records: [{ studentId: testStudentId, status: "LATE" }],
        });
      expect(upsertUpdate.status).toBe(200);
    });

    it("generates course-specific fees without duplicates, records partial/full payments, receipts, reversals & adjustments", async () => {
      // Generate Jan 2027 fees for this student (2 courses via 2 batches: SSC + HSC!)
      const gen1 = await request(app)
        .post("/api/v1/fees/generate")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          billingMonth: 1,
          billingYear: 2027,
          studentId: testStudentId,
        });
      expect(gen1.status).toBe(201);
      expect(gen1.body.data.createdCount).toBe(2);

      // Second generation skips duplicates
      const gen2 = await request(app)
        .post("/api/v1/fees/generate")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          billingMonth: 1,
          billingYear: 2027,
          studentId: testStudentId,
        });
      expect(gen2.status).toBe(201);
      expect(gen2.body.data.createdCount).toBe(0);
      expect(gen2.body.data.skippedCount).toBe(2);

      const listFees = await request(app)
        .get(`/api/v1/fees?studentId=${testStudentId}&billingMonth=1&billingYear=2027`)
        .set("Authorization", `Bearer ${staffToken}`);
      expect(listFees.status).toBe(200);
      expect(listFees.body.data).toHaveLength(2);
      for (const r of listFees.body.data) {
        createdFeeRecordIds.push(r.id);
      }
      testFeeRecordId = listFees.body.data[0].id;
      const netDue = listFees.body.data[0].netDue;

      // Apply discount
      const discRes = await request(app)
        .patch(`/api/v1/fees/${testFeeRecordId}/discount`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({ discountAmount: 200, notes: "Merit scholarship" });
      expect(discRes.status).toBe(200);
      const adjustedDue = netDue - 200;

      // Overpayment rejected
      const overpay = await request(app)
        .post(`/api/v1/fees/${testFeeRecordId}/payments`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          amount: adjustedDue + 500,
          paymentMethod: "CASH",
        });
      expect(overpay.status).toBe(400);
      expect(overpay.body.error.code).toBe("OVERPAYMENT_NOT_ALLOWED");

      // Partial payment with idempotency key
      const idemKey = `pay-test-${Date.now()}`;
      const partialRes = await request(app)
        .post(`/api/v1/fees/${testFeeRecordId}/payments`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          amount: 1000,
          paymentMethod: "BKASH",
          transactionRef: "BKX998877",
          idempotencyKey: idemKey,
        });
      expect(partialRes.status).toBe(201);
      expect(partialRes.body.data.feeRecord.status).toBe("PARTIAL");
      expect(partialRes.body.data.payment.receiptNumber).toMatch(/^RCP-\d{4}-\d{5}$/);
      testPaymentId = partialRes.body.data.payment.id;

      // Duplicate idempotencyKey rejected
      const dupPay = await request(app)
        .post(`/api/v1/fees/${testFeeRecordId}/payments`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          amount: 1000,
          paymentMethod: "BKASH",
          idempotencyKey: idemKey,
        });
      expect(dupPay.status).toBe(409);

      // Receipt retrieval
      const receiptRes = await request(app)
        .get(`/api/v1/fees/payments/${testPaymentId}/receipt`)
        .set("Authorization", `Bearer ${staffToken}`);
      expect(receiptRes.status).toBe(200);
      expect(receiptRes.body.data.student.id).toBe(testStudentId);

      // ADMIN_STAFF cannot reverse payment (CENTER_OWNER only)
      const staffRevDenied = await request(app)
        .post(`/api/v1/fees/payments/${testPaymentId}/reverse`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({ amount: 400, reason: "Test unauthorized" });
      expect(staffRevDenied.status).toBe(403);

      // Reversal exceeding original payment rejected
      const overRev = await request(app)
        .post(`/api/v1/fees/payments/${testPaymentId}/reverse`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ amount: 1200, reason: "Too high" });
      expect(overRev.status).toBe(400);
      expect(overRev.body.error.code).toBe("REVERSAL_EXCEEDS_ORIGINAL");

      // Valid partial reversal (400 DEBIT -> remaining paid 600)
      const revOk = await request(app)
        .post(`/api/v1/fees/payments/${testPaymentId}/reverse`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ amount: 400, reason: "Wrong bKash entry correction" });
      expect(revOk.status).toBe(201);
      expect(revOk.body.data.reversal.direction).toBe("DEBIT");
      expect(revOk.body.data.feeRecord.amountPaid).toBe(600);

      // Adjustment (CREDIT remaining balance to mark PAID)
      const remaining = adjustedDue - 600;
      const adjRes = await request(app)
        .post(`/api/v1/fees/${testFeeRecordId}/adjustments`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          amount: remaining,
          direction: "CREDIT",
          paymentMethod: "BANK_TRANSFER",
          reason: "Direct bank settlement adjustment",
        });
      expect(adjRes.status).toBe(201);
      expect(adjRes.body.data.feeRecord.status).toBe("PAID");
    });

    it("enforces cross-tenant isolation across Phase 4 endpoints", async () => {
      const [feeRes, stuPatch, noticeRes] = await Promise.all([
        request(app)
          .get(`/api/v1/fees?studentId=${testStudentId}`)
          .set("Authorization", `Bearer ${tenantBOwnerToken}`),
        request(app)
          .patch(`/api/v1/students/${testStudentId}`)
          .set("Authorization", `Bearer ${tenantBOwnerToken}`)
          .send({ fullName: "Hijacked" }),
        request(app)
          .get("/api/v1/notices")
          .set("Authorization", `Bearer ${tenantBOwnerToken}`),
      ]);

      expect(feeRes.status).toBe(200);
      expect(feeRes.body.data).toHaveLength(0);
      expect(stuPatch.status).toBe(404);
      expect(noticeRes.status).toBe(200);
      expect(noticeRes.body.data).toHaveLength(0);
    });
  });

  describe("Notice Management & Institution Settings", () => {
    it("creates, pins, publishes/unpublishes, filters by audience, and soft-deletes a Notice", async () => {
      const createRes = await request(app)
        .post("/api/v1/notices")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          title: "Phase 4 Test Notice",
          content: "Notice visible only to teachers once published.",
          category: "ACADEMIC",
          targetAudience: "TEACHERS",
          isPublished: false,
          isPinned: false,
        });
      expect(createRes.status).toBe(201);
      const noticeId = createRes.body.data.id;
      createdNoticeIds.push(noticeId);

      // Student should not see draft or teacher-only notice
      const studentList1 = await request(app)
        .get("/api/v1/notices")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(
        studentList1.body.data.some((n: { id: string }) => n.id === noticeId)
      ).toBe(false);

      // Publish & pin
      const pubRes = await request(app)
        .patch(`/api/v1/notices/${noticeId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ isPublished: true, isPinned: true });
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.isPublished).toBe(true);
      expect(pubRes.body.data.isPinned).toBe(true);

      // Teacher sees it, Student still does not
      const teacherList = await request(app)
        .get("/api/v1/notices")
        .set("Authorization", `Bearer ${teacherToken}`);
      expect(
        teacherList.body.data.some((n: { id: string }) => n.id === noticeId)
      ).toBe(true);

      const studentList2 = await request(app)
        .get("/api/v1/notices")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(
        studentList2.body.data.some((n: { id: string }) => n.id === noticeId)
      ).toBe(false);

      // Soft delete
      const delRes = await request(app)
        .delete(`/api/v1/notices/${noticeId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(delRes.status).toBe(200);
    });

    it("reads and updates Institution Settings exclusively for CENTER_OWNER", async () => {
      const getRes = await request(app)
        .get("/api/v1/tenants/current")
        .set("Authorization", `Bearer ${staffToken}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.slug).toBe("bright-future");

      // ADMIN_STAFF forbidden from updating institution settings
      const staffUpdate = await request(app)
        .patch("/api/v1/tenants/current")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({ tagline: "Unauthorized change" });
      expect(staffUpdate.status).toBe(403);

      // Guardian forbidden from reading settings
      const guardianRead = await request(app)
        .get("/api/v1/tenants/current")
        .set("Authorization", `Bearer ${guardianToken}`);
      expect(guardianRead.status).toBe(403);

      // CENTER_OWNER updates and restores tagline cleanly
      const originalTagline = getRes.body.data.tagline;
      const updateRes = await request(app)
        .patch("/api/v1/tenants/current")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          websiteConfig: { academicSession: "2026-2027", defaultFeeDueDay: 10 },
        });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.data.websiteConfig.academicSession).toBe("2026-2027");

      // Restore original tagline if needed
      if (originalTagline) {
        await request(app)
          .patch("/api/v1/tenants/current")
          .set("Authorization", `Bearer ${ownerToken}`)
          .send({ tagline: originalTagline });
      }
    });

    it("prevents STUDENT from viewing classmate contact PII on GET /batches/:id (P0 regression)", async () => {
      const res = await request(app)
        .get(`/api/v1/batches/${unassignedBatchId}`)
        .set("Authorization", `Bearer ${studentToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.course).toBeDefined();
      expect(res.body.data.classRoutines.length).toBeGreaterThan(0);
      expect(res.body.data._count.studentBatches).toBeGreaterThan(0);
      expect(res.body.data.studentBatches).toEqual([]);
      expect(res.body.data.teacher?.phone).toBeUndefined();
    });

    it("prevents TEACHER from receiving financial feeSummary on GET /students/:id (P0 regression)", async () => {
      const assignedStudent = await prisma.studentBatch.findFirstOrThrow({
        where: {
          tenantId,
          batchId: existingBatchId,
          status: "ACTIVE",
        },
        select: { studentId: true },
      });

      const res = await request(app)
        .get(`/api/v1/students/${assignedStudent.studentId}`)
        .set("Authorization", `Bearer ${teacherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.attendanceSummary).toBeDefined();
      expect(res.body.data.studentBatches.length).toBeGreaterThan(0);
      expect(res.body.data.feeSummary).toBeNull();
    });

    it("wires defaultFeeDueDay and receiptPrefix from Institution Settings into fee & receipt generation", async () => {
      const tempStuRes = await request(app)
        .post("/api/v1/students")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          fullName: "Settings Fee Wiring Student",
          phone: "+8801815888777",
          guardianName: "Settings Guardian",
          guardianPhone: "+8801715888777",
          primaryCourseId: existingCourseId,
          batchIds: [unassignedBatchId],
        });
      expect(tempStuRes.status).toBe(201);
      const stuId = tempStuRes.body.data.id as string;
      createdStudentIds.push(stuId);

      try {
        await request(app)
          .patch("/api/v1/tenants/current")
          .set("Authorization", `Bearer ${ownerToken}`)
          .send({
            websiteConfig: { defaultFeeDueDay: 18, receiptPrefix: "BFCC" },
          });

        const genRes = await request(app)
          .post("/api/v1/fees/generate")
          .set("Authorization", `Bearer ${staffToken}`)
          .send({
            billingMonth: 2,
            billingYear: 2027,
            studentId: stuId,
          });
        expect(genRes.status).toBe(201);
        expect(genRes.body.data.createdCount).toBe(1);

        const listRes = await request(app)
          .get(`/api/v1/fees?studentId=${stuId}&billingMonth=2&billingYear=2027`)
          .set("Authorization", `Bearer ${staffToken}`);
        expect(listRes.status).toBe(200);
        const rec = listRes.body.data[0];
        createdFeeRecordIds.push(rec.id);
        expect(rec.dueDate.slice(0, 10)).toBe("2027-02-18");

        const payRes = await request(app)
          .post(`/api/v1/fees/${rec.id}/payments`)
          .set("Authorization", `Bearer ${staffToken}`)
          .send({ amount: 500, paymentMethod: "CASH" });
        expect(payRes.status).toBe(201);
        expect(payRes.body.data.payment.receiptNumber).toMatch(/^BFCC-\d{4}-\d{5}$/);
      } finally {
        await request(app)
          .patch("/api/v1/tenants/current")
          .set("Authorization", `Bearer ${ownerToken}`)
          .send({
            websiteConfig: { defaultFeeDueDay: 10, receiptPrefix: "RCP" },
          });
      }
    });
  });
});
