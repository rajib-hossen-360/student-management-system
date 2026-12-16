"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Archive,
  CheckCircle2,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Pin,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  DashboardSkeleton,
  EmptyState,
  ErrorState,
} from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { TranslationDictionary } from "@/i18n/types";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
import type { NoticeItem } from "@/types/phase4";

function buildNoticeSchema(t: TranslationDictionary) {
  return z.object({
    title: z.string().trim().min(3, t.common.validation.minChars(3)).max(180),
    content: z.string().trim().min(5, t.common.validation.minChars(5)).max(4000),
    category: z.enum([
      "GENERAL",
      "ACADEMIC",
      "EXAM",
      "FEE",
      "HOLIDAY",
      "ADMISSION",
    ]),
    targetAudience: z.enum(["ALL", "STUDENTS", "TEACHERS", "GUARDIANS"]),
    isPublished: z.boolean(),
    isPinned: z.boolean(),
  });
}

type NoticeFormValues = z.infer<ReturnType<typeof buildNoticeSchema>>;

const NOTICE_CATEGORIES = [
  "GENERAL",
  "ACADEMIC",
  "EXAM",
  "FEE",
  "HOLIDAY",
  "ADMISSION",
] as const;

export default function NoticesPage() {
  const { user, token } = useAuth();
  const {
    t,
    fmtDate,
    fmtNumber,
    statusLabel,
    noticeCategoryLabel,
    noticeAudienceLabel,
    apiErrorMessage,
  } = useLanguage();
  const canManage =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";

  const noticeSchema = useMemo(() => buildNoticeSchema(t), [t]);

  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [audienceFilter, setAudienceFilter] = useState("ALL");
  const [publishedFilter, setPublishedFilter] = useState<
    "all" | "published" | "draft"
  >("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<NoticeItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<NoticeItem | null>(null);
  const [archiving, setArchiving] = useState(false);

  const form = useForm<NoticeFormValues>({
    resolver: zodResolver(noticeSchema),
    defaultValues: {
      title: "",
      content: "",
      category: "GENERAL",
      targetAudience: "ALL",
      isPublished: true,
      isPinned: false,
    },
  });

  const loadNotices = useCallback(async () => {
    if (
      !token ||
      !user ||
      ![
        "CENTER_OWNER",
        "ADMIN_STAFF",
        "TEACHER",
        "STUDENT",
        "GUARDIAN",
      ].includes(user.role)
    )
      return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (categoryFilter !== "ALL") params.set("category", categoryFilter);
      if (audienceFilter !== "ALL") params.set("targetAudience", audienceFilter);
      if (canManage) params.set("published", publishedFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await apiFetch<NoticeItem[]>(
        `/notices?${params.toString()}`,
        {
          token,
        }
      );
      setNotices(res.data);
    } catch (err) {
      setError(apiErrorMessage(err, t.notices.loadFailed));
    } finally {
      setLoading(false);
    }
  }, [
    token,
    user,
    categoryFilter,
    audienceFilter,
    publishedFilter,
    search,
    canManage,
    apiErrorMessage,
    t.notices.loadFailed,
  ]);

  useEffect(() => {
    void loadNotices();
  }, [loadNotices]);

  function openCreate() {
    setEditing(null);
    form.reset({
      title: "",
      content: "",
      category: "GENERAL",
      targetAudience: "ALL",
      isPublished: true,
      isPinned: false,
    });
    setFormOpen(true);
  }

  function openEdit(n: NoticeItem) {
    setEditing(n);
    form.reset({
      title: n.title,
      content: n.content,
      category: n.category,
      targetAudience: n.targetAudience,
      isPublished: n.isPublished,
      isPinned: n.isPinned,
    });
    setFormOpen(true);
  }

  async function onSubmit(values: NoticeFormValues) {
    if (!token) return;
    try {
      if (editing) {
        await apiFetch(`/notices/${editing.id}`, {
          method: "PATCH",
          token,
          body: JSON.stringify(values),
        });
        toast.success(t.notices.updatedToast);
      } else {
        await apiFetch("/notices", {
          method: "POST",
          token,
          body: JSON.stringify(values),
        });
        toast.success(t.notices.createdToast);
      }
      setFormOpen(false);
      await loadNotices();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.notices.saveFailed));
    }
  }

  async function toggleQuick(
    n: NoticeItem,
    patch: { isPublished?: boolean; isPinned?: boolean }
  ) {
    if (!token) return;
    try {
      await apiFetch(`/notices/${n.id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify(patch),
      });
      toast.success(t.notices.updatedToast);
      await loadNotices();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.common.updateFailed));
    }
  }

  async function handleArchive() {
    if (!token || !archiveTarget) return;
    setArchiving(true);
    try {
      await apiFetch(`/notices/${archiveTarget.id}`, {
        method: "DELETE",
        token,
      });
      toast.success(t.notices.archivedToast);
      setArchiveTarget(null);
      await loadNotices();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.notices.archiveFailed));
    } finally {
      setArchiving(false);
    }
  }

  const stats = useMemo(() => {
    const published = notices.filter((n) => n.isPublished).length;
    const pinned = notices.filter((n) => n.isPinned).length;
    return { total: notices.length, published, pinned };
  }, [notices]);

  return (
    <RoleGuard
      allowedRoles={[
        "CENTER_OWNER",
        "ADMIN_STAFF",
        "TEACHER",
        "STUDENT",
        "GUARDIAN",
      ]}
    >
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title={t.notices.pageTitle}
            description={t.notices.pageDesc}
            actions={
              canManage ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  {t.notices.createNotice}
                </Button>
              ) : null
            }
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title={t.notices.visibleNotices}
              value={fmtNumber(stats.total)}
              icon={Megaphone}
              tone="indigo"
            />
            <StatCard
              title={t.notices.publishedCount}
              value={fmtNumber(stats.published)}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title={t.notices.pinnedCount}
              value={fmtNumber(stats.pinned)}
              icon={Pin}
              tone="amber"
            />
          </div>

          <Card>
            <CardContent className="flex flex-wrap items-center gap-3 p-4">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.notices.searchPlaceholder}
                className="w-full sm:max-w-xs text-sm"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
              >
                <option value="ALL">{t.common.allCategories}</option>
                {NOTICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {noticeCategoryLabel(c)}
                  </option>
                ))}
              </select>
              {canManage ? (
                <>
                  <select
                    value={audienceFilter}
                    onChange={(e) => setAudienceFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allAudiences}</option>
                    <option value="STUDENTS">
                      {noticeAudienceLabel("STUDENTS")}
                    </option>
                    <option value="TEACHERS">
                      {noticeAudienceLabel("TEACHERS")}
                    </option>
                    <option value="GUARDIANS">
                      {noticeAudienceLabel("GUARDIANS")}
                    </option>
                  </select>
                  <select
                    value={publishedFilter}
                    onChange={(e) =>
                      setPublishedFilter(
                        e.target.value as "all" | "published" | "draft"
                      )
                    }
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="all">
                      {t.notices.allPublishedAndDrafts}
                    </option>
                    <option value="published">
                      {t.notices.publishedOnlyOption}
                    </option>
                    <option value="draft">{t.notices.draftsOnlyOption}</option>
                  </select>
                </>
              ) : null}
            </CardContent>
          </Card>

          {loading ? (
            <DashboardSkeleton />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadNotices()} />
          ) : notices.length === 0 ? (
            <EmptyState
              title={t.notices.emptyTitle}
              description={t.notices.emptyDesc}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {notices.map((n) => (
                <Card
                  key={n.id}
                  className={
                    n.isPinned ? "border-indigo-300 bg-indigo-50/20" : ""
                  }
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            status={n.category}
                            label={noticeCategoryLabel(n.category)}
                          />
                          <Badge variant="outline">
                            {t.notices.audienceBadge(
                              noticeAudienceLabel(n.targetAudience)
                            )}
                          </Badge>
                          {n.isPinned ? (
                            <Badge variant="default">
                              {t.notices.pinnedBadge}
                            </Badge>
                          ) : null}
                          {!n.isPublished ? (
                            <Badge variant="warning">
                              {statusLabel("DRAFT")}
                            </Badge>
                          ) : null}
                        </div>
                        <CardTitle className="pt-1 text-base">
                          {n.title}
                        </CardTitle>
                        <CardDescription>
                          {n.isPublished
                            ? t.notices.publishedDate(fmtDate(n.publishedAt))
                            : t.notices.draftDate(fmtDate(n.createdAt))}
                          {n.author
                            ? ` • ${t.notices.byAuthor(n.author.name)}`
                            : ""}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-slate-600 whitespace-pre-line">
                      {n.content}
                    </p>
                    {canManage ? (
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEdit(n)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {t.common.edit}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void toggleQuick(n, { isPublished: !n.isPublished })
                          }
                        >
                          {n.isPublished ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              {t.notices.unpublish}
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              {t.notices.publish}
                            </>
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void toggleQuick(n, { isPinned: !n.isPinned })
                          }
                        >
                          <Pin className="h-3.5 w-3.5" />
                          {n.isPinned ? t.notices.unpin : t.notices.pin}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title={t.common.archive}
                          className="text-rose-600 ml-auto"
                          onClick={() => setArchiveTarget(n)}
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {editing
                  ? t.notices.editModalTitle
                  : t.notices.createModalTitle}
              </DialogTitle>
              <DialogDescription>{t.notices.modalDesc}</DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.notices.titleLabel}
                </label>
                <Input {...form.register("title")} />
                {form.formState.errors.title ? (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.title.message}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.notices.categoryLabel}
                  </label>
                  <select
                    {...form.register("category")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    {NOTICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {noticeCategoryLabel(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.notices.audienceLabel}
                  </label>
                  <select
                    {...form.register("targetAudience")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="ALL">{noticeAudienceLabel("ALL")}</option>
                    <option value="STUDENTS">
                      {noticeAudienceLabel("STUDENTS")}
                    </option>
                    <option value="TEACHERS">
                      {noticeAudienceLabel("TEACHERS")}
                    </option>
                    <option value="GUARDIANS">
                      {noticeAudienceLabel("GUARDIANS")}
                    </option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.notices.contentLabel}
                </label>
                <textarea
                  rows={4}
                  {...form.register("content")}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                {form.formState.errors.content ? (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.content.message}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    {...form.register("isPublished")}
                    className="h-4 w-4"
                  />
                  {t.notices.publishImmediately}
                </label>
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    {...form.register("isPinned")}
                    className="h-4 w-4"
                  />
                  {t.notices.pinTop}
                </label>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFormOpen(false)}
                >
                  {t.common.cancel}
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting
                    ? t.common.saving
                    : editing
                      ? t.common.saveChanges
                      : t.notices.createModalTitle}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={archiveTarget !== null}
          onOpenChange={(open) => {
            if (!open) setArchiveTarget(null);
          }}
          title={t.notices.archiveTitle}
          description={t.notices.archiveDesc(archiveTarget?.title ?? "")}
          confirmLabel={t.common.archive}
          variant="destructive"
          isPending={archiving}
          onConfirm={handleArchive}
        />
      </AppShell>
    </RoleGuard>
  );
}
