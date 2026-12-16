import "dotenv/config";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pgPool, prisma } from "../src/config/prisma.js";
import { UserRole } from "../src/generated/prisma/client.js";
import {
  computeExamEvaluation,
  DEFAULT_GRADING_SCALE,
} from "../src/modules/exams/exams.service.js";

const app = createApp();
const DEMO_PASS = process.env.DEMO_USER_PASSWORD || "Demo@2026!";

async function loginAs(email: string, password = DEMO_PASS) {
  return request(app).post("/api/v1/auth/login").send({ email, password });
}

describe("Phase 5: Admission Management & Examinations/Results", () => {
  let ownerToken = "";
  let staffToken = "";
  let teacherToken = "";
  let studentToken = "";
  let guardianToken = "";

  let tenantId = "";
  let sscCourseId = "";
  let sscBatchId = ""; // SSC-MOR-A (not assigned to teacher@brightfuture.demo)
  let hscCourseId = "";
  let hscAssignedBatchId = ""; // HSC-MOR-A (assigned to TCH-001)
  let ownStudentId = "";

  let tenantBId = "";
  let tenantBOwnerToken = "";
  const tenantBSlug = "phase5-iso-test";

  const createdInquiryIds: string[] = [];
  const createdApplicationIds: string[] = [];
  const createdStudentIds: string[] = [];
  const createdExamIds: string[] = [];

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
    ownStudentId = studentRes.body.data.user.studentId;

    const sscCourse = await prisma.course.findFirstOrThrow({
      where: { tenantId, code: "SSC-SCI-2026" },
    });
    sscCourseId = sscCourse.id;

    const sscBatch = await prisma.batch.findFirstOrThrow({
      where: { tenantId, code: "SSC-MOR-A" },
    });
    sscBatchId = sscBatch.id;

    const hscCourse = await prisma.course.findFirstOrThrow({
      where: { tenantId, code: "HSC-SCI-2026" },
    });
    hscCourseId = hscCourse.id;

    const hscBatch = await prisma.batch.findFirstOrThrow({
      where: { tenantId, code: "HSC-MOR-A" },
    });
    hscAssignedBatchId = hscBatch.id;

    // Ephemeral second tenant for isolation verification
    const existingB = await prisma.tenant.findUnique({
      where: { slug: tenantBSlug },
    });
    const tB =
      existingB ??
      (await prisma.tenant.create({
        data: {
          name: "Phase 5 Isolation Tenant",
          slug: tenantBSlug,
          subscriptionPlan: "STARTER",
          isActive: true,
        },
      }));
    tenantBId = tB.id;

    const hash = await bcrypt.hash(DEMO_PASS, 10);
    await prisma.user.upsert({
      where: { email: "owner@phase5-iso.local" },
      update: { tenantId: tenantBId, passwordHash: hash, isActive: true },
      create: {
        tenantId: tenantBId,
        name: "Tenant B Owner",
        email: "owner@phase5-iso.local",
        passwordHash: hash,
        role: UserRole.CENTER_OWNER,
        isActive: true,
      },
    });
    const loginB = await loginAs("owner@phase5-iso.local");
    tenantBOwnerToken = loginB.body.data.token;
  });

  afterAll(async () => {
    if (createdApplicationIds.length > 0) {
      await prisma.admissionApplication.deleteMany({
        where: { id: { in: createdApplicationIds } },
      });
    }
    if (createdInquiryIds.length > 0) {
      await prisma.admissionInquiry.deleteMany({
        where: { id: { in: createdInquiryIds } },
      });
    }
    if (createdStudentIds.length > 0) {
      await prisma.feePayment.deleteMany({
        where: { studentId: { in: createdStudentIds } },
      });
      await prisma.feeRecord.deleteMany({
        where: { studentId: { in: createdStudentIds } },
      });
      await prisma.studentBatch.deleteMany({
        where: { studentId: { in: createdStudentIds } },
      });
      await prisma.student.deleteMany({
        where: { id: { in: createdStudentIds } },
      });
    }
    if (createdExamIds.length > 0) {
      await prisma.examResult.deleteMany({
        where: { examinationId: { in: createdExamIds } },
      });
      await prisma.examination.deleteMany({
        where: { id: { in: createdExamIds } },
      });
    }
    await prisma.auditLog.deleteMany({
      where: {
        entityId: {
          in: [
            ...createdInquiryIds,
            ...createdApplicationIds,
            ...createdStudentIds,
            ...createdExamIds,
          ],
        },
      },
    });
    if (tenantBId) {
      await prisma.auditLog.deleteMany({ where: { tenantId: tenantBId } });
      await prisma.user.deleteMany({ where: { tenantId: tenantBId } });
      await prisma.tenant.delete({ where: { id: tenantBId } }).catch(() => {});
    }
    await prisma.$disconnect();
    await pgPool.end();
  });

  describe("Admission Management Workflow", () => {
    it("enforces RBAC on admissions routes for Teacher, Student, and Guardian", async () => {
      for (const tok of [teacherToken, studentToken, guardianToken]) {
        const res = await request(app)
          .get("/api/v1/admissions/overview")
          .set("Authorization", `Bearer ${tok}`);
        expect(res.status).toBe(403);
      }
    });

    it("performs enquiry CRUD, conversion to application, approval, rejection, enrollment, duplicate guard, and fee bill integration", async () => {
      // 1. Create Enquiry
      const inqRes = await request(app)
        .post("/api/v1/admissions/inquiries")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          applicantName: "Phase5 Test Applicant",
          phone: "+8801899554433",
          email: "p5app@example.com",
          guardianName: "Phase5 Guardian",
          guardianPhone: "+8801799554433",
          interestedCourseId: sscCourseId,
          source: "WEBSITE",
          followUpNotes: "Initial inquiry",
        });
      expect(inqRes.status).toBe(201);
      const inquiryId = inqRes.body.data.id as string;
      createdInquiryIds.push(inquiryId);

      // Update Enquiry
      const updRes = await request(app)
        .patch(`/api/v1/admissions/inquiries/${inquiryId}`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({ status: "CONTACTED", followUpNotes: "Spoke with guardian" });
      expect(updRes.status).toBe(200);
      expect(updRes.body.data.status).toBe("CONTACTED");

      // Cross-tenant isolation check
      const crossInq = await request(app)
        .get(`/api/v1/admissions/inquiries/${inquiryId}`)
        .set("Authorization", `Bearer ${tenantBOwnerToken}`);
      expect(crossInq.status).toBe(404);

      // 2. Convert Enquiry -> Application
      const convRes = await request(app)
        .post(`/api/v1/admissions/inquiries/${inquiryId}/convert-application`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          courseId: sscCourseId,
          preferredBatchId: sscBatchId,
          guardianRelation: "Father",
        });
      expect(convRes.status).toBe(201);
      expect(convRes.body.data.applicationRef).toMatch(/^ADM-\d{4}-\d{4}$/);
      expect(convRes.body.data.status).toBe("PENDING");
      const appId = convRes.body.data.id as string;
      createdApplicationIds.push(appId);

      // Duplicate conversion rejected
      const dupConv = await request(app)
        .post(`/api/v1/admissions/inquiries/${inquiryId}/convert-application`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({ courseId: sscCourseId });
      expect(dupConv.status).toBe(409);

      // Cannot enroll BEFORE approval
      const unapprovedEnroll = await request(app)
        .post(`/api/v1/admissions/applications/${appId}/enroll`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ batchIds: [sscBatchId] });
      expect(unapprovedEnroll.status).toBe(400);

      // 3. Review: UNDER_REVIEW -> APPROVED
      const rev1 = await request(app)
        .post(`/api/v1/admissions/applications/${appId}/review`)
        .set("Authorization", `Bearer ${staffToken}`)
        .send({ decision: "UNDER_REVIEW", decisionNotes: "Checking docs" });
      expect(rev1.status).toBe(200);
      expect(rev1.body.data.status).toBe("UNDER_REVIEW");

      const rev2 = await request(app)
        .post(`/api/v1/admissions/applications/${appId}/review`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ decision: "APPROVED", decisionNotes: "Eligible for SSC Science" });
      expect(rev2.status).toBe(200);
      expect(rev2.body.data.status).toBe("APPROVED");
      expect(rev2.body.data.approvedAt).toBeTruthy();

      // 4. Enroll Approved Application -> Student + Batch + Optional Fee Bill
      const enrollRes = await request(app)
        .post(`/api/v1/admissions/applications/${appId}/enroll`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          primaryCourseId: sscCourseId,
          batchIds: [sscBatchId],
          createAdmissionFeeBill: true,
        });
      expect(enrollRes.status).toBe(201);
      const newStudentId = enrollRes.body.data.student.id as string;
      createdStudentIds.push(newStudentId);
      expect(enrollRes.body.data.application.status).toBe("ADMITTED");
      expect(enrollRes.body.data.enrolledBatchCount).toBe(1);
      expect(enrollRes.body.data.createdFeeRecord).toBeTruthy();

      // Duplicate direct enrollment for same name+phone blocked
      const directApp = await request(app)
        .post("/api/v1/admissions/applications")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          applicantName: "Phase5 Test Applicant",
          phone: "+8801899554433",
          guardianName: "Phase5 Guardian",
          guardianPhone: "+8801799554433",
          courseId: sscCourseId,
        });
      expect(directApp.status).toBe(201);
      const app2Id = directApp.body.data.id as string;
      createdApplicationIds.push(app2Id);

      await request(app)
        .post(`/api/v1/admissions/applications/${app2Id}/review`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ decision: "APPROVED" });

      const dupEnroll = await request(app)
        .post(`/api/v1/admissions/applications/${app2Id}/enroll`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ batchIds: [sscBatchId] });
      expect(dupEnroll.status).toBe(409);

      // 5. Reject workflow + soft archive enquiry
      const rejRes = await request(app)
        .post(`/api/v1/admissions/applications/${app2Id}/review`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ decision: "REJECTED", decisionNotes: "Duplicate applicant" });
      expect(rejRes.status).toBe(200);
      expect(rejRes.body.data.status).toBe("REJECTED");
      expect(rejRes.body.data.rejectedAt).toBeTruthy();

      // Create & archive another enquiry
      const inq2 = await request(app)
        .post("/api/v1/admissions/inquiries")
        .set("Authorization", `Bearer ${staffToken}`)
        .send({
          applicantName: "Phase5 Archive Lead",
          phone: "+8801899111222",
        });
      expect(inq2.status).toBe(201);
      createdInquiryIds.push(inq2.body.data.id);

      const delRes = await request(app)
        .delete(`/api/v1/admissions/inquiries/${inq2.body.data.id}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(delRes.status).toBe(200);

      // Overview returns real counts
      const ovRes = await request(app)
        .get("/api/v1/admissions/overview")
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(ovRes.status).toBe(200);
      expect(ovRes.body.data.totalEnquiries).toBeGreaterThanOrEqual(13);
      expect(ovRes.body.data.successfulAdmissions).toBeGreaterThanOrEqual(1);
    });
  });

  describe("Examinations, Marks, Grades, Merit List & Publishing", () => {
    it("computes accurate percentage, pass/fail, and grade evaluation helper", () => {
      expect(computeExamEvaluation(85, 100, 40, DEFAULT_GRADING_SCALE)).toEqual({
        percentage: 85,
        grade: "A+",
        isPassed: true,
      });
      expect(computeExamEvaluation(38, 100, 40, DEFAULT_GRADING_SCALE)).toEqual({
        percentage: 38,
        grade: "D",
        isPassed: false,
      });
      expect(computeExamEvaluation(24, 60, 24, DEFAULT_GRADING_SCALE)).toEqual({
        percentage: 40,
        grade: "C",
        isPassed: true,
      });
    });

    it("supports exam CRUD, batch-course & teacher scoping, marks entry validation, tie-aware merit ranking, publishing lock, and controlled correction", async () => {
      // Teacher cannot create exam for unassigned SSC batch
      const badTeacherExam = await request(app)
        .post("/api/v1/exams")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          title: "Unauthorized Teacher Exam",
          examType: "WEEKLY",
          subject: "Physics",
          courseId: sscCourseId,
          batchId: sscBatchId,
          examDate: "2026-12-20",
          durationMinutes: 45,
          totalMarks: 50,
          passMarks: 20,
        });
      expect(badTeacherExam.status).toBe(403);

      // Course/batch mismatch rejected
      const mismatchExam = await request(app)
        .post("/api/v1/exams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          title: "Mismatch Exam",
          examType: "WEEKLY",
          subject: "Physics",
          courseId: sscCourseId,
          batchId: hscAssignedBatchId,
          examDate: "2026-12-20",
          durationMinutes: 60,
          totalMarks: 100,
          passMarks: 40,
        });
      expect(mismatchExam.status).toBe(400);

      // Pass marks > total marks rejected by Zod
      const badBounds = await request(app)
        .post("/api/v1/exams")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          title: "Bad Bounds Exam",
          examType: "WEEKLY",
          subject: "Physics",
          courseId: hscCourseId,
          batchId: hscAssignedBatchId,
          examDate: "2026-12-20",
          durationMinutes: 60,
          totalMarks: 50,
          passMarks: 60,
        });
      expect(badBounds.status).toBe(400);

      // Teacher creates exam for assigned HSC batch
      const createRes = await request(app)
        .post("/api/v1/exams")
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          title: "Phase 5 HSC Physics Evaluation",
          examType: "MODEL_TEST",
          subject: "Physics",
          courseId: hscCourseId,
          batchId: hscAssignedBatchId,
          examDate: "2026-12-22",
          durationMinutes: 90,
          totalMarks: 100,
          passMarks: 40,
          description: "Phase 5 integration test exam",
        });
      expect(createRes.status).toBe(201);
      const examId = createRes.body.data.id as string;
      createdExamIds.push(examId);

      // Cross-tenant access blocked
      const crossExam = await request(app)
        .get(`/api/v1/exams/${examId}`)
        .set("Authorization", `Bearer ${tenantBOwnerToken}`);
      expect(crossExam.status).toBe(404);

      // Load marks sheet for enrolled students in HSC-MOR-A
      const sheetRes = await request(app)
        .get(`/api/v1/exams/${examId}/marks-sheet`)
        .set("Authorization", `Bearer ${teacherToken}`);
      expect(sheetRes.status).toBe(200);
      const rows = sheetRes.body.data.rows as Array<{ studentId: string }>;
      expect(rows.length).toBeGreaterThanOrEqual(4);

      const s1 = rows[0]!.studentId;
      const s2 = rows[1]!.studentId;
      const s3 = rows[2]!.studentId;
      const s4 = rows[3]!.studentId;

      // Validation: marks > totalMarks rejected
      const overMarks = await request(app)
        .post(`/api/v1/exams/${examId}/marks`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ records: [{ studentId: s1, marksObtained: 105 }] });
      expect(overMarks.status).toBe(400);

      // Validation: non-batch student rejected
      const nonEnrolled = await request(app)
        .post(`/api/v1/exams/${examId}/marks`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ records: [{ studentId: ownStudentId, marksObtained: 80 }] });
      expect(nonEnrolled.status).toBe(400);

      // Validation: duplicate student in payload rejected
      const dupPayload = await request(app)
        .post(`/api/v1/exams/${examId}/marks`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          records: [
            { studentId: s1, marksObtained: 80 },
            { studentId: s1, marksObtained: 85 },
          ],
        });
      expect(dupPayload.status).toBe(400);

      // Enter valid marks with a tie (92, 84, 84, 35)
      const saveMarks = await request(app)
        .post(`/api/v1/exams/${examId}/marks`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({
          records: [
            { studentId: s1, marksObtained: 92, remarks: "Top score" },
            { studentId: s2, marksObtained: 84 },
            { studentId: s3, marksObtained: 84 },
            { studentId: s4, marksObtained: 35, remarks: "Needs review" },
          ],
        });
      expect(saveMarks.status).toBe(200);
      expect(saveMarks.body.data.savedCount).toBe(4);

      // Student cannot view unpublished merit list
      const unpubMerit = await request(app)
        .get(`/api/v1/exams/${examId}/merit-list`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(unpubMerit.status).toBe(403);

      // Verify competition ranking (1, 2, 2, 4) & pass/fail calculations for teacher
      const meritRes = await request(app)
        .get(`/api/v1/exams/${examId}/merit-list`)
        .set("Authorization", `Bearer ${teacherToken}`);
      expect(meritRes.status).toBe(200);
      const merit = meritRes.body.data.meritList as Array<{
        id: string;
        studentId: string;
        rank: number;
        grade: string;
        isPassed: boolean;
        marksObtained: number;
      }>;
      expect(merit.map((m) => m.rank)).toEqual([1, 2, 2, 4]);
      expect(merit[0]!.grade).toBe("A+");
      expect(merit[0]!.isPassed).toBe(true);
      expect(merit[3]!.grade).toBe("D");
      expect(merit[3]!.isPassed).toBe(false);

      // Teacher cannot publish results
      const teacherPub = await request(app)
        .post(`/api/v1/exams/${examId}/publish`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ publish: true });
      expect(teacherPub.status).toBe(403);

      // Owner publishes results
      const pubRes = await request(app)
        .post(`/api/v1/exams/${examId}/publish`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ publish: true });
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.status).toBe("PUBLISHED");

      // After publication, standard marks entry is locked
      const lockedSave = await request(app)
        .post(`/api/v1/exams/${examId}/marks`)
        .set("Authorization", `Bearer ${teacherToken}`)
        .send({ records: [{ studentId: s4, marksObtained: 55 }] });
      expect(lockedSave.status).toBe(400);

      // Controlled admin correction workflow updates score & recalculates ranks
      const targetResultId = merit[3]!.id;
      const corrRes = await request(app)
        .patch(`/api/v1/exams/${examId}/results/${targetResultId}/correct`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          marksObtained: 88,
          reason: "Re-checked omitted page 4 answer marks",
        });
      expect(corrRes.status).toBe(200);
      expect(corrRes.body.data.marksObtained).toBe(88);
      expect(corrRes.body.data.grade).toBe("A+");
      expect(corrRes.body.data.isPassed).toBe(true);
      expect(corrRes.body.data.rank).toBe(2);

      // Student & Guardian published results scope
      const stuRes = await request(app)
        .get("/api/v1/exams/results/my")
        .set("Authorization", `Bearer ${studentToken}`);
      expect(stuRes.status).toBe(200);
      expect(
        stuRes.body.data.every(
          (r: { studentId: string; examination: { status: string } }) =>
            r.studentId === ownStudentId && r.examination.status === "PUBLISHED"
        )
      ).toBe(true);

      const guardRes = await request(app)
        .get("/api/v1/exams/results/my")
        .set("Authorization", `Bearer ${guardianToken}`);
      expect(guardRes.status).toBe(200);
      expect(guardRes.body.data.length).toBeGreaterThanOrEqual(1);

      // Archive test exam
      const archExam = await request(app)
        .delete(`/api/v1/exams/${examId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(archExam.status).toBe(200);
    });
  });
});
