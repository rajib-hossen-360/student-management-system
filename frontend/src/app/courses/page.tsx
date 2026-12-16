"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Archive,
  BookOpen,
  CheckCircle2,
  Eye,
  Layers,
  Pencil,
  Plus,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { ErrorState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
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
import type { CourseItem } from "@/types/phase4";

function buildCourseSchema(t: TranslationDictionary) {
  return z.object({
    code: z.string().trim().min(2, t.common.validation.minChars(2)).max(40),
    name: z.string().trim().min(2, t.common.validation.minChars(2)).max(120),
    category: z.string().trim().min(2, t.common.validation.minChars(2)).max(80),
    description: z.string().trim().max(1000).optional(),
    durationMonths: z.coerce.number().int().min(1).max(60),
    monthlyFee: z.coerce.number().min(0).max(1000000),
    admissionFee: z.coerce.number().min(0).max(1000000),
    isActive: z.boolean(),
  });
}

type CourseFormValues = z.infer<ReturnType<typeof buildCourseSchema>>;

export default function CoursesPage() {
  const { user, token } = useAuth();
  const { t, fmtCurrency, fmtNumber, statusLabel, apiErrorMessage } =
    useLanguage();
  const isOwner = user?.role === "CENTER_OWNER";

  const courseSchema = useMemo(() => buildCourseSchema(t), [t]);

  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CourseItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CourseItem | null>(null);
  const [archiving, setArchiving] = useState(false);

  const form = useForm<CourseFormValues>({
    resolver: zodResolver(courseSchema),
    defaultValues: {
      code: "",
      name: "",
      category: "",
      description: "",
      durationMonths: 10,
      monthlyFee: 2500,
      admissionFee: 1500,
      isActive: true,
    },
  });

  const loadCourses = useCallback(async () => {
    if (
      !token ||
      !user ||
      !["CENTER_OWNER", "ADMIN_STAFF"].includes(user.role)
    )
      return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<CourseItem[]>(
        `/courses?status=${statusFilter}&limit=100`,
        { token }
      );
      setCourses(res.data);
    } catch (err) {
      setError({ err });
    } finally {
      setLoading(false);
    }
  }, [token, user, statusFilter]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  function openCreate() {
    setEditing(null);
    form.reset({
      code: "",
      name: "",
      category: "",
      description: "",
      durationMonths: 10,
      monthlyFee: 2500,
      admissionFee: 1500,
      isActive: true,
    });
    setFormOpen(true);
  }

  function openEdit(c: CourseItem) {
    setEditing(c);
    form.reset({
      code: c.code,
      name: c.name,
      category: c.category,
      description: c.description ?? "",
      durationMonths: c.durationMonths,
      monthlyFee: c.monthlyFee,
      admissionFee: c.admissionFee,
      isActive: c.isActive,
    });
    setFormOpen(true);
  }

  async function onSubmit(values: CourseFormValues) {
    if (!token) return;
    try {
      const payload = {
        ...values,
        description: values.description?.trim() || null,
      };
      if (editing) {
        await apiFetch(`/courses/${editing.id}`, {
          method: "PATCH",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.courses.updatedToast);
      } else {
        await apiFetch("/courses", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.courses.createdToast);
      }
      setFormOpen(false);
      await loadCourses();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.courses.saveFailed));
    }
  }

  async function handleArchive() {
    if (!token || !archiveTarget) return;
    setArchiving(true);
    try {
      await apiFetch(`/courses/${archiveTarget.id}`, {
        method: "DELETE",
        token,
      });
      toast.success(t.courses.archivedToast(archiveTarget.name));
      setArchiveTarget(null);
      await loadCourses();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.courses.archiveFailed));
    } finally {
      setArchiving(false);
    }
  }

  const stats = useMemo(() => {
    const active = courses.filter((c) => c.isActive).length;
    const batches = courses.reduce((s, c) => s + (c._count?.batches ?? 0), 0);
    const students = courses.reduce(
      (s, c) => s + (c._count?.primaryStudents ?? 0),
      0
    );
    return { total: courses.length, active, batches, students };
  }, [courses]);

  const columns: DataTableColumn<CourseItem>[] = [
    {
      key: "course",
      header: t.courses.colCourse,
      render: (c) => (
        <div>
          <p className="font-medium text-slate-900">{c.name}</p>
          <p className="font-mono text-xs text-slate-500">{c.code}</p>
        </div>
      ),
    },
    {
      key: "category",
      header: t.courses.colCategory,
      render: (c) => c.category,
    },
    {
      key: "duration",
      header: t.courses.colDuration,
      render: (c) => t.courses.durationMonths(fmtNumber(c.durationMonths)),
    },
    {
      key: "fees",
      header: t.courses.colFeeStructure,
      render: (c) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-900">
            {t.courses.monthlyLabel(fmtCurrency(c.monthlyFee))}
          </p>
          <p className="text-slate-500">
            {t.courses.admissionLabel(fmtCurrency(c.admissionFee))}
          </p>
        </div>
      ),
    },
    {
      key: "counts",
      header: t.courses.colEnrollment,
      render: (c) => (
        <span className="text-xs text-slate-600">
          {t.courses.batchesStudentsSummary(
            fmtNumber(c._count?.batches ?? 0),
            fmtNumber(c._count?.primaryStudents ?? 0)
          )}
        </span>
      ),
    },
    {
      key: "status",
      header: t.common.status,
      render: (c) => (
        <StatusBadge status={c.isActive ? "ACTIVE" : "INACTIVE"} />
      ),
    },
    {
      key: "actions",
      header: t.common.actions,
      className: "text-right",
      render: (c) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" asChild>
            <Link href={`/courses/${c.id}`}>
              <Eye className="h-3.5 w-3.5" />
              {t.common.view}
            </Link>
          </Button>
          {isOwner ? (
            <>
              <Button
                size="sm"
                variant="ghost"
                title={t.common.edit}
                onClick={() => openEdit(c)}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title={t.common.archive}
                className="text-rose-600 hover:text-rose-700"
                onClick={() => setArchiveTarget(c)}
              >
                <Archive className="h-3.5 w-3.5" />
              </Button>
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <RoleGuard allowedRoles={["CENTER_OWNER", "ADMIN_STAFF"]}>
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title={t.courses.pageTitle}
            description={t.courses.pageDesc}
            actions={
              isOwner ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  {t.courses.addCourse}
                </Button>
              ) : null
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title={t.courses.totalCourses}
              value={fmtNumber(stats.total)}
              icon={BookOpen}
              tone="indigo"
            />
            <StatCard
              title={t.courses.activeCourses}
              value={fmtNumber(stats.active)}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title={t.courses.linkedBatches}
              value={fmtNumber(stats.batches)}
              icon={Layers}
              tone="amber"
            />
            <StatCard
              title={t.courses.enrolledStudents}
              value={fmtNumber(stats.students)}
              icon={Users}
              tone="slate"
            />
          </div>

          {error ? (
            <ErrorState
              message={apiErrorMessage(error.err, t.courses.loadFailed)}
              onRetry={() => void loadCourses()}
            />
          ) : (
            <DataTable
              data={courses}
              columns={columns}
              keyExtractor={(c) => c.id}
              isLoading={loading}
              searchPlaceholder={t.courses.searchPlaceholder}
              searchFilter={(c, q) =>
                c.name.toLowerCase().includes(q) ||
                c.code.toLowerCase().includes(q) ||
                c.category.toLowerCase().includes(q)
              }
              emptyTitle={t.courses.emptyTitle}
              emptyDescription={t.courses.emptyDesc}
              toolbarExtra={
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {(["all", "active", "inactive"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                        statusFilter === s
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      {s === "all"
                        ? t.common.all
                        : s === "active"
                          ? statusLabel("ACTIVE")
                          : statusLabel("INACTIVE")}
                    </button>
                  ))}
                </div>
              }
            />
          )}
        </div>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {editing
                  ? t.courses.editModalTitle
                  : t.courses.createModalTitle}
              </DialogTitle>
              <DialogDescription>{t.courses.modalDesc}</DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.courses.courseCode}
                  </label>
                  <Input
                    {...form.register("code")}
                    placeholder="HSC-SCI-2027"
                  />
                  {form.formState.errors.code ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.code.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.courses.category}
                  </label>
                  <Input
                    {...form.register("category")}
                    placeholder="Academic (Class 11–12)"
                  />
                  {form.formState.errors.category ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.category.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.courses.courseName}
                </label>
                <Input
                  {...form.register("name")}
                  placeholder="HSC Science Intensive"
                />
                {form.formState.errors.name ? (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.name.message}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.courses.durationLabel}
                  </label>
                  <Input
                    type="number"
                    {...form.register("durationMonths")}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.courses.monthlyFeeLabel}
                  </label>
                  <Input type="number" {...form.register("monthlyFee")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.courses.admissionFeeLabel}
                  </label>
                  <Input type="number" {...form.register("admissionFee")} />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.courses.descriptionLabel}
                </label>
                <textarea
                  rows={3}
                  {...form.register("description")}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  {...form.register("isActive")}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                {t.courses.activeOpenEnrollment}
              </label>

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
                      : t.courses.createModalTitle}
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
          title={t.courses.archiveTitle}
          description={t.courses.archiveDesc(
            archiveTarget?.name ?? "",
            archiveTarget?.code ?? ""
          )}
          confirmLabel={t.common.archive}
          variant="destructive"
          isPending={archiving}
          onConfirm={handleArchive}
        />
      </AppShell>
    </RoleGuard>
  );
}
