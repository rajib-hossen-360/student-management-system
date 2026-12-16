import { prisma } from "../../config/prisma.js";
import { SubscriptionPlan, type Prisma } from "../../generated/prisma/client.js";
import { recordAuditLog } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";

export async function getPlatformOverview() {
  const [tenants, recentActivities] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        subscriptionPlan: true,
        isActive: true,
        createdAt: true,
        _count: {
          select: {
            students: { where: { deletedAt: null } },
            teachers: { where: { deletedAt: null } },
            batches: { where: { deletedAt: null } },
            courses: { where: { deletedAt: null } },
            users: true,
          },
        },
      },
    }),
    prisma.auditLog.findMany({
      where: {
        OR: [
          { tenantId: null },
          { action: { in: ["TENANT_INITIALIZED", "TENANT_UPDATED", "TENANT_STATUS_CHANGED"] } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        details: true,
        createdAt: true,
        user: {
          select: { name: true, role: true },
        },
      },
    }),
  ]);

  const totalCoachingCenters = tenants.length;
  const activeCoachingCenters = tenants.filter((t) => t.isActive).length;
  const inactiveCoachingCenters = totalCoachingCenters - activeCoachingCenters;

  const planCounts = {
    STARTER: 0,
    PROFESSIONAL: 0,
    COMPLETE: 0,
  };
  let totalManagedStudents = 0;
  let totalManagedTeachers = 0;
  let totalManagedBatches = 0;

  for (const t of tenants) {
    planCounts[t.subscriptionPlan] += 1;
    totalManagedStudents += t._count.students;
    totalManagedTeachers += t._count.teachers;
    totalManagedBatches += t._count.batches;
  }

  const subscriptionBreakdown = (Object.keys(planCounts) as SubscriptionPlan[]).map(
    (plan) => ({
      plan,
      count: planCounts[plan],
    })
  );

  return {
    summary: {
      totalCoachingCenters,
      activeCoachingCenters,
      inactiveCoachingCenters,
      totalManagedStudents,
      totalManagedTeachers,
      totalManagedBatches,
    },
    subscriptionBreakdown,
    tenants: tenants.map((t) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      subscriptionPlan: t.subscriptionPlan,
      isActive: t.isActive,
      createdAt: t.createdAt,
      counts: t._count,
    })),
    recentActivities,
  };
}

export async function listTenants(filters: {
  search?: string;
  status: "all" | "active" | "inactive";
  plan?: SubscriptionPlan;
}) {
  const where: Prisma.TenantWhereInput = {};
  if (filters.status === "active") where.isActive = true;
  if (filters.status === "inactive") where.isActive = false;
  if (filters.plan) where.subscriptionPlan = filters.plan;
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { slug: { contains: filters.search, mode: "insensitive" } },
      { email: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const tenants = await prisma.tenant.findMany({
    where,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      slug: true,
      customDomain: true,
      tagline: true,
      phone: true,
      email: true,
      address: true,
      subscriptionPlan: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          students: { where: { deletedAt: null } },
          teachers: { where: { deletedAt: null } },
          batches: { where: { deletedAt: null } },
          courses: { where: { deletedAt: null } },
          users: true,
        },
      },
    },
  });

  return tenants.map((t) => ({
    ...t,
    counts: t._count,
    _count: undefined,
  }));
}

export async function getTenantDetails(id: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      customDomain: true,
      tagline: true,
      phone: true,
      email: true,
      address: true,
      subscriptionPlan: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          students: { where: { deletedAt: null } },
          teachers: { where: { deletedAt: null } },
          batches: { where: { deletedAt: null } },
          courses: { where: { deletedAt: null } },
          users: true,
        },
      },
    },
  });

  if (!tenant) {
    throw new AppError(404, "TENANT_NOT_FOUND", "Coaching center tenant not found");
  }

  return {
    ...tenant,
    counts: tenant._count,
    _count: undefined,
  };
}

export async function updateTenant(
  id: string,
  actorUserId: string,
  data: {
    isActive?: boolean;
    subscriptionPlan?: SubscriptionPlan;
    name?: string;
    tagline?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
  }
) {
  const existing = await prisma.tenant.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError(404, "TENANT_NOT_FOUND", "Coaching center tenant not found");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const nextTenant = await tx.tenant.update({
      where: { id },
      data,
      select: {
        id: true,
        name: true,
        slug: true,
        subscriptionPlan: true,
        isActive: true,
        phone: true,
        email: true,
        address: true,
        updatedAt: true,
      },
    });

    await recordAuditLog(
      {
        tenantId: null,
        userId: actorUserId,
        action:
          data.isActive !== undefined && data.isActive !== existing.isActive
            ? "TENANT_STATUS_CHANGED"
            : "TENANT_UPDATED",
        entityType: "Tenant",
        entityId: id,
        details: {
          slug: nextTenant.slug,
          isActive: nextTenant.isActive,
          subscriptionPlan: nextTenant.subscriptionPlan,
        },
      },
      tx
    );

    return nextTenant;
  });

  return updated;
}
