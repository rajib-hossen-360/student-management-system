import "dotenv/config";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pgPool, prisma } from "../src/config/prisma.js";
import { UserRole } from "../src/generated/prisma/client.js";
import { clearRateLimitBuckets } from "../src/middleware/rateLimit.js";

const app = createApp();
const DEMO_PASS = process.env.DEMO_USER_PASSWORD || "Demo@2026!";

async function loginAs(email: string, password = DEMO_PASS) {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  return res;
}

describe("Phase 3: Authentication, RBAC, Platform Super Admin & Multi-Tenant Isolation", () => {
  let superAdminToken = "";
  let ownerToken = "";
  let staffToken = "";
  let teacherToken = "";
  let studentToken = "";
  let guardianToken = "";

  let brightFutureTenantId = "";
  let ownStudentId = "";
  let otherStudentId = "";
  let unassignedBatchId = "";

  // Isolated ephemeral second tenant for cross-tenant security tests
  const testTenantSlug = "test-sec-academy";
  let testTenantId = "";
  let testOwnerEmail = "owner@test-sec-academy.local";
  let testOwnerToken = "";

  beforeAll(async () => {
    const [saRes, ownerRes, staffRes, teacherRes, studentRes, guardianRes] =
      await Promise.all([
        loginAs("superadmin@edupulse.demo"),
        loginAs("owner@brightfuture.demo"),
        loginAs("staff@brightfuture.demo"),
        loginAs("teacher@brightfuture.demo"),
        loginAs("student@brightfuture.demo"),
        loginAs("guardian@brightfuture.demo"),
      ]);

    expect(saRes.status).toBe(200);
    expect(ownerRes.status).toBe(200);
    expect(staffRes.status).toBe(200);
    expect(teacherRes.status).toBe(200);
    expect(studentRes.status).toBe(200);
    expect(guardianRes.status).toBe(200);

    superAdminToken = saRes.body.data.token;
    ownerToken = ownerRes.body.data.token;
    staffToken = staffRes.body.data.token;
    teacherToken = teacherRes.body.data.token;
    studentToken = studentRes.body.data.token;
    guardianToken = guardianRes.body.data.token;

    brightFutureTenantId = ownerRes.body.data.user.tenantId;
    ownStudentId = studentRes.body.data.user.studentId;

    const otherStudent = await prisma.student.findFirstOrThrow({
      where: {
        tenantId: brightFutureTenantId,
        studentCode: "BFCC-2026-0025",
      },
      select: { id: true },
    });
    otherStudentId = otherStudent.id;

    // SSC-MOR-A is not assigned to teacher@brightfuture.demo (TCH-001)
    const sscBatch = await prisma.batch.findFirstOrThrow({
      where: { tenantId: brightFutureTenantId, code: "SSC-MOR-A" },
      select: { id: true },
    });
    unassignedBatchId = sscBatch.id;

    // Create ephemeral second tenant cleanly for cross-tenant isolation tests
    const existingTestTenant = await prisma.tenant.findUnique({
      where: { slug: testTenantSlug },
    });
    if (existingTestTenant) {
      testTenantId = existingTestTenant.id;
    } else {
      const created = await prisma.tenant.create({
        data: {
          name: "Test Security Academy",
          slug: testTenantSlug,
          isActive: true,
        },
      });
      testTenantId = created.id;
    }

    const passwordHash = await bcrypt.hash(DEMO_PASS, 10);
    await prisma.user.upsert({
      where: { email: testOwnerEmail },
      update: { tenantId: testTenantId, isActive: true, passwordHash },
      create: {
        tenantId: testTenantId,
        name: "Test Tenant B Owner",
        email: testOwnerEmail,
        passwordHash,
        role: UserRole.CENTER_OWNER,
        isActive: true,
      },
    });

    const testLogin = await loginAs(testOwnerEmail);
    expect(testLogin.status).toBe(200);
    testOwnerToken = testLogin.body.data.token;
  });

  afterAll(async () => {
    if (testTenantId) {
      await prisma.auditLog.deleteMany({
        where: { OR: [{ tenantId: testTenantId }, { entityId: testTenantId }] },
      });
      await prisma.user.deleteMany({ where: { tenantId: testTenantId } });
      await prisma.tenant.deleteMany({ where: { id: testTenantId } });
    }
    await prisma.$disconnect();
    await pgPool.end();
  });

  describe("Authentication", () => {
    it("rejects invalid passwords with 401", async () => {
      const res = await loginAs("owner@brightfuture.demo", "WrongPassword123!");
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("rejects unauthenticated requests to /auth/me", async () => {
      const res = await request(app).get("/api/v1/auth/me");
      expect(res.status).toBe(401);
    });

    it("returns verified profile from /auth/me", async () => {
      const res = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${guardianToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.role).toBe("GUARDIAN");
      expect(res.body.data.linkedStudents).toHaveLength(2);
    });

    it("rejects disallowed CORS origins cleanly with 403 CORS_FORBIDDEN", async () => {
      const blocked = await request(app)
        .get("/api/v1/health")
        .set("Origin", "https://malicious.example.com");
      expect(blocked.status).toBe(403);
      expect(blocked.body.error.code).toBe("CORS_FORBIDDEN");
      expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
    });

    it("rate-limits brute-force logins per IP+email without locking out shared NAT coworkers or leaking account existence", async () => {
      clearRateLimitBuckets();
      try {
        const sharedNatIp = "198.51.100.42";
        const targetExisting = "owner@brightfuture.demo";
        const targetMissing = "nonexistent-user@brightfuture.demo";

        for (let i = 0; i < 5; i += 1) {
          const r1 = await request(app)
            .post("/api/v1/auth/login")
            .set("x-vercel-forwarded-for", sharedNatIp)
            .send({ email: targetExisting, password: "WrongPassword123!" });
          expect(r1.status).toBe(401);

          const r2 = await request(app)
            .post("/api/v1/auth/login")
            .set("x-vercel-forwarded-for", sharedNatIp)
            .send({ email: targetMissing, password: "WrongPassword123!" });
          expect(r2.status).toBe(401);
        }

        const blockedExisting = await request(app)
          .post("/api/v1/auth/login")
          .set("x-vercel-forwarded-for", sharedNatIp)
          .send({ email: targetExisting, password: DEMO_PASS });
        const blockedMissing = await request(app)
          .post("/api/v1/auth/login")
          .set("x-vercel-forwarded-for", sharedNatIp)
          .send({ email: targetMissing, password: "WrongPassword123!" });

        expect(blockedExisting.status).toBe(429);
        expect(blockedMissing.status).toBe(429);
        expect(blockedExisting.body.error).toEqual(blockedMissing.body.error);
        expect(blockedExisting.body.error.code).toBe("RATE_LIMITED");
        expect(Number(blockedExisting.headers["retry-after"])).toBeGreaterThan(0);

        // Another user behind the same coaching center NAT IP can still sign in cleanly
        const coworkerRes = await request(app)
          .post("/api/v1/auth/login")
          .set("x-vercel-forwarded-for", sharedNatIp)
          .send({ email: "staff@brightfuture.demo", password: DEMO_PASS });
        expect(coworkerRes.status).toBe(200);

        // Legitimate owner signing in from a different IP is not blocked by single-IP attempts
        const legitOtherIp = await request(app)
          .post("/api/v1/auth/login")
          .set("x-vercel-forwarded-for", "203.0.113.19")
          .send({ email: targetExisting, password: DEMO_PASS });
        expect(legitOtherIp.status).toBe(200);
      } finally {
        clearRateLimitBuckets();
      }
    });

    it("rate-limits repeated distributed login failures per email and repeated change-password failures", async () => {
      clearRateLimitBuckets();
      try {
        for (let i = 0; i < 15; i += 1) {
          const r = await request(app)
            .post("/api/v1/auth/login")
            .set("x-vercel-forwarded-for", `203.0.113.${50 + i}`)
            .send({ email: testOwnerEmail, password: "BadPassword!" });
          expect(r.status).toBe(401);
        }

        const distBlocked = await request(app)
          .post("/api/v1/auth/login")
          .set("x-vercel-forwarded-for", "203.0.113.200")
          .send({ email: testOwnerEmail, password: DEMO_PASS });
        expect(distBlocked.status).toBe(429);
        expect(distBlocked.body.error.code).toBe("RATE_LIMITED");

        for (let i = 0; i < 5; i += 1) {
          const cp = await request(app)
            .post("/api/v1/auth/change-password")
            .set("Authorization", `Bearer ${testOwnerToken}`)
            .send({
              currentPassword: "WrongCurrentPassword!",
              newPassword: "NewStrongPassword#2026",
            });
          expect(cp.status).toBe(400);
        }

        const cpBlocked = await request(app)
          .post("/api/v1/auth/change-password")
          .set("Authorization", `Bearer ${testOwnerToken}`)
          .send({
            currentPassword: DEMO_PASS,
            newPassword: "NewStrongPassword#2026",
          });
        expect(cpBlocked.status).toBe(429);
        expect(cpBlocked.body.error.code).toBe("RATE_LIMITED");
      } finally {
        clearRateLimitBuckets();
      }
    });
  });

  describe("Super Admin & Platform Isolation", () => {
    it("allows SUPER_ADMIN to access platform overview and tenants without leaking private student PII", async () => {
      const res = await request(app)
        .get("/api/v1/platform/overview")
        .set("Authorization", `Bearer ${superAdminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.summary.totalCoachingCenters).toBeGreaterThanOrEqual(1);
      expect(JSON.stringify(res.body.data)).not.toContain("BFCC-2026-0001");
    });

    it("blocks SUPER_ADMIN from accessing private tenant operational endpoints", async () => {
      const [dashRes, stuRes, batchRes] = await Promise.all([
        request(app)
          .get("/api/v1/dashboard/overview")
          .set("Authorization", `Bearer ${superAdminToken}`),
        request(app)
          .get("/api/v1/students")
          .set("Authorization", `Bearer ${superAdminToken}`),
        request(app)
          .get("/api/v1/batches")
          .set("Authorization", `Bearer ${superAdminToken}`),
      ]);
      expect(dashRes.status).toBe(403);
      expect(stuRes.status).toBe(403);
      expect(batchRes.status).toBe(403);
    });

    it("blocks all tenant roles from /api/v1/platform/*", async () => {
      for (const token of [
        ownerToken,
        staffToken,
        teacherToken,
        studentToken,
        guardianToken,
      ]) {
        const res = await request(app)
          .get("/api/v1/platform/overview")
          .set("Authorization", `Bearer ${token}`);
        expect(res.status).toBe(403);
      }
    });

    it("immediately invalidates tenant JWT access when SUPER_ADMIN deactivates the tenant", async () => {
      const deactivate = await request(app)
        .patch(`/api/v1/platform/tenants/${testTenantId}`)
        .set("Authorization", `Bearer ${superAdminToken}`)
        .send({ isActive: false });
      expect(deactivate.status).toBe(200);
      expect(deactivate.body.data.isActive).toBe(false);

      const blockedDash = await request(app)
        .get("/api/v1/dashboard/overview")
        .set("Authorization", `Bearer ${testOwnerToken}`);
      expect(blockedDash.status).toBe(403);
      expect(blockedDash.body.error.code).toBe("TENANT_INACTIVE");

      const reactivate = await request(app)
        .patch(`/api/v1/platform/tenants/${testTenantId}`)
        .set("Authorization", `Bearer ${superAdminToken}`)
        .send({ isActive: true });
      expect(reactivate.status).toBe(200);
    });
  });

  describe("Role-Aware Dashboard & Row-Level Scoping", () => {
    it("returns real DB-derived metrics on /dashboard/overview for CENTER_OWNER", async () => {
      const res = await request(app)
        .get("/api/v1/dashboard/overview")
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.kpis.totalStudents).toBe(50);
      expect(res.body.data.kpis.totalTeachers).toBe(8);
      expect(res.body.data.kpis.totalBatches).toBe(5);
      expect(res.body.data.charts.attendanceOverview.length).toBeGreaterThan(0);
      expect(res.body.data.charts.monthlyRevenueOverview.length).toBeGreaterThan(0);
    });

    it("scopes TEACHER to assigned batches and blocks unassigned batch/student", async () => {
      const batchList = await request(app)
        .get("/api/v1/batches")
        .set("Authorization", `Bearer ${teacherToken}`);
      expect(batchList.status).toBe(200);
      expect(batchList.body.data.length).toBeGreaterThan(0);
      expect(batchList.body.data.length).toBeLessThan(5);

      const deniedBatch = await request(app)
        .get(`/api/v1/batches/${unassignedBatchId}`)
        .set("Authorization", `Bearer ${teacherToken}`);
      expect(deniedBatch.status).toBe(403);
    });

    it("scopes STUDENT exclusively to own profile and blocks other students", async () => {
      const ownRes = await request(app)
        .get(`/api/v1/students/${ownStudentId}`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(ownRes.status).toBe(200);

      const otherRes = await request(app)
        .get(`/api/v1/students/${otherStudentId}`)
        .set("Authorization", `Bearer ${studentToken}`);
      expect(otherRes.status).toBe(403);
    });

    it("scopes GUARDIAN exclusively to linked students and blocks unlinked students", async () => {
      const listRes = await request(app)
        .get("/api/v1/students")
        .set("Authorization", `Bearer ${guardianToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data).toHaveLength(2);

      const deniedRes = await request(app)
        .get(`/api/v1/students/${otherStudentId}`)
        .set("Authorization", `Bearer ${guardianToken}`);
      expect(deniedRes.status).toBe(403);
    });
  });

  describe("Cross-Tenant Isolation", () => {
    it("prevents Tenant B from reading Tenant A students or batches even via untrusted query params", async () => {
      const [studentsRes, singleStudentRes, singleBatchRes] = await Promise.all([
        request(app)
          .get(`/api/v1/students?tenantId=${brightFutureTenantId}`)
          .set("Authorization", `Bearer ${testOwnerToken}`),
        request(app)
          .get(`/api/v1/students/${ownStudentId}`)
          .set("Authorization", `Bearer ${testOwnerToken}`),
        request(app)
          .get(`/api/v1/batches/${unassignedBatchId}`)
          .set("Authorization", `Bearer ${testOwnerToken}`),
      ]);

      expect(studentsRes.status).toBe(200);
      expect(studentsRes.body.data).toHaveLength(0);
      expect(singleStudentRes.status).toBe(404);
      expect(singleBatchRes.status).toBe(404);
    });

    it("confirms chk_user_super_admin_tenant DB constraint is present", async () => {
      const res = await pgPool.query(
        "SELECT conname FROM pg_constraint WHERE conname = 'chk_user_super_admin_tenant'"
      );
      expect(res.rowCount).toBe(1);
    });
  });
});
