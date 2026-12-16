import { prisma } from "../../config/prisma.js";
import {
  NoticeAudience,
  NoticeCategory,
  UserRole,
  type Prisma,
} from "../../generated/prisma/client.js";
import type { TenantAuthContext } from "../../types/express.js";
import { recordAuditLog } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";
import { buildPaginationMeta } from "../../utils/pagination.js";

function allowedAudiencesForRole(role: UserRole): NoticeAudience[] | null {
  if (role === UserRole.CENTER_OWNER || role === UserRole.ADMIN_STAFF) {
    return null;
  }
  if (role === UserRole.TEACHER) {
    return [NoticeAudience.ALL, NoticeAudience.TEACHERS];
  }
  if (role === UserRole.STUDENT) {
    return [NoticeAudience.ALL, NoticeAudience.STUDENTS];
  }
  if (role === UserRole.GUARDIAN) {
    return [NoticeAudience.ALL, NoticeAudience.GUARDIANS];
  }
  return [NoticeAudience.ALL];
}

export async function listNotices(
  auth: TenantAuthContext,
  filters: {
    page: number;
    limit: number;
    category?: NoticeCategory;
    targetAudience?: NoticeAudience;
    published: "all" | "published" | "draft";
    search?: string;
  }
) {
  const roleAudiences = allowedAudiencesForRole(auth.role);
  const isStaff =
    auth.role === UserRole.CENTER_OWNER || auth.role === UserRole.ADMIN_STAFF;

  const where: Prisma.NoticeWhereInput = {
    tenantId: auth.tenantId,
    deletedAt: null,
    ...(filters.category ? { category: filters.category } : {}),
    ...(isStaff
      ? {
          ...(filters.targetAudience
            ? { targetAudience: filters.targetAudience }
            : {}),
          ...(filters.published === "published" ? { isPublished: true } : {}),
          ...(filters.published === "draft" ? { isPublished: false } : {}),
        }
      : {
          isPublished: true,
          targetAudience: {
            in:
              filters.targetAudience &&
              roleAudiences?.includes(filters.targetAudience)
                ? [filters.targetAudience]
                : (roleAudiences ?? [NoticeAudience.ALL]),
          },
        }),
    ...(filters.search
      ? {
          OR: [
            { title: { contains: filters.search, mode: "insensitive" } },
            { content: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (filters.page - 1) * filters.limit;

  const [total, items] = await Promise.all([
    prisma.notice.count({ where }),
    prisma.notice.findMany({
      where,
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: filters.limit,
      include: {
        author: { select: { id: true, name: true, role: true } },
      },
    }),
  ]);

  return {
    items,
    pagination: buildPaginationMeta(total, filters.page, filters.limit),
  };
}

export async function createNotice(
  auth: TenantAuthContext,
  data: {
    title: string;
    content: string;
    category: NoticeCategory;
    targetAudience: NoticeAudience;
    isPublished: boolean;
    isPinned: boolean;
  }
) {
  return prisma.$transaction(async (tx) => {
    const notice = await tx.notice.create({
      data: {
        tenantId: auth.tenantId,
        title: data.title,
        content: data.content,
        category: data.category,
        targetAudience: data.targetAudience,
        isPublished: data.isPublished,
        isPinned: data.isPinned,
        publishedAt: data.isPublished ? new Date() : null,
        authorId: auth.userId,
      },
      include: {
        author: { select: { id: true, name: true, role: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "NOTICE_CREATED",
        entityType: "Notice",
        entityId: notice.id,
        details: { title: notice.title, isPublished: notice.isPublished },
      },
      tx
    );

    return notice;
  });
}

export async function updateNotice(
  auth: TenantAuthContext,
  noticeId: string,
  data: {
    title?: string;
    content?: string;
    category?: NoticeCategory;
    targetAudience?: NoticeAudience;
    isPublished?: boolean;
    isPinned?: boolean;
  }
) {
  const existing = await prisma.notice.findFirst({
    where: { id: noticeId, tenantId: auth.tenantId, deletedAt: null },
  });
  if (!existing) {
    throw new AppError(404, "NOTICE_NOT_FOUND", "Notice not found");
  }

  let nextPublishedAt = existing.publishedAt;
  if (data.isPublished === true && !existing.isPublished) {
    nextPublishedAt = new Date();
  } else if (data.isPublished === false) {
    nextPublishedAt = null;
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.notice.update({
      where: { id: noticeId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.content !== undefined ? { content: data.content } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.targetAudience !== undefined
          ? { targetAudience: data.targetAudience }
          : {}),
        ...(data.isPublished !== undefined
          ? { isPublished: data.isPublished, publishedAt: nextPublishedAt }
          : {}),
        ...(data.isPinned !== undefined ? { isPinned: data.isPinned } : {}),
      },
      include: {
        author: { select: { id: true, name: true, role: true } },
      },
    });

    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "NOTICE_UPDATED",
        entityType: "Notice",
        entityId: noticeId,
        details: {
          title: updated.title,
          isPublished: updated.isPublished,
          isPinned: updated.isPinned,
        },
      },
      tx
    );

    return updated;
  });
}

export async function archiveNotice(
  auth: TenantAuthContext,
  noticeId: string
) {
  const existing = await prisma.notice.findFirst({
    where: { id: noticeId, tenantId: auth.tenantId, deletedAt: null },
    select: { id: true, title: true },
  });
  if (!existing) {
    throw new AppError(404, "NOTICE_NOT_FOUND", "Notice not found");
  }

  await prisma.$transaction(async (tx) => {
    await tx.notice.update({
      where: { id: noticeId },
      data: { deletedAt: new Date(), isPublished: false },
    });
    await recordAuditLog(
      {
        tenantId: auth.tenantId,
        userId: auth.userId,
        action: "NOTICE_ARCHIVED",
        entityType: "Notice",
        entityId: noticeId,
        details: { title: existing.title },
      },
      tx
    );
  });

  return { archived: true };
}
