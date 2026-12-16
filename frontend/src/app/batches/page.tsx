"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Archive,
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
import type { BatchItem, CourseItem, TeacherItem } from "@/types/phase4";

function buildBatchSchema(t: TranslationDictionary) {
  return z
    .object({
      name: z.string().trim().min(2, t.common.validation.minChars(2)).max(120),
      courseId: z.string().min(1, t.common.validation.selectCourse),
      teacherId: z.string().optional(),
      scheduleDays: z.string().trim().min(2, t.common.validation.required),
      startTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, t.common.validation.invalidTime),
      endTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, t.common.validation.invalidTime),
      room: z.string().trim().max(60).optional(),
      maxCapacity: z.coerce.number().int().min(1).max(500),
      startDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, t.common.validation.invalidDate),
      status: z.enum(["UPCOMING", "ACTIVE", "COMPLETED", "ARCHIVED"]),
    })
    .refine((v) => v.startTime < v.endTime, {
      message: t.common.validation.endTimeAfterStart,
      path: ["endTime"],
    });
}

type BatchFormValues = z.infer<ReturnType<typeof buildBatchSchema>>;

export default function BatchesPage() {
  const { user, token } = useAuth();
  const { t, fmtNumber, fmtPercent, statusLabel, apiErrorMessage } =
    useLanguage();
  const canEdit =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";
  const isOwner = user?.role === "CENTER_OWNER";

  const batchSchema = useMemo(() => buildBatchSchema(t), [t]);

  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [courseFilter, setCourseFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BatchItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<BatchItem | null>(null);
  const [archiving, setArchiving] = useState(false);

  const form = useForm<BatchFormValues>({
    resolver: zodResolver(batchSchema),
    defaultValues: {
      name: "",
      courseId: "",
      teacherId: "",
      scheduleDays: "Sat, Mon, Wed",
      startTime: "09:00",
      endTime: "11:00",
      room: "Room 101",
      maxCapacity: 30,
      startDate: new Date().toISOString().slice(0, 10),
      status: "ACTIVE",
    },
  });

  const loadData = useCallback(async () => {
    if (
      !token ||
      !user ||
      !["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT"].includes(
        user.role
      )
    )
      return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (courseFilter !== "ALL") params.set("courseId", courseFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const [bRes, cRes, tRes] = await Promise.all([
        apiFetch<BatchItem[]>(`/batches?${params.toString()}`, { token }),
        canEdit
          ? apiFetch<CourseItem[]>("/courses?limit=100", { token })
          : Promise.resolve({ data: [] as CourseItem[] }),
        canEdit
          ? apiFetch<TeacherItem[]>("/teachers?limit=100", { token })
          : Promise.resolve({ data: [] as TeacherItem[] }),
      ]);
      setBatches(bRes.data);
      setCourses(cRes.data);
      setTeachers(tRes.data);
    } catch (err) {
      setError(apiErrorMessage(err, t.batches.loadFailed));
    } finally {
      setLoading(false);
    }
  }, [
    token,
    user,
    courseFilter,
    statusFilter,
    canEdit,
    apiErrorMessage,
    t.batches.loadFailed,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    form.reset({
      name: "",
      courseId: courses[0]?.id ?? "",
      teacherId: "",
      scheduleDays: "Sat, Mon, Wed",
      startTime: "09:00",
      endTime: "11:00",
      room: "Room 101",
      maxCapacity: 30,
      startDate: new Date().toISOString().slice(0, 10),
      status: "ACTIVE",
    });
    setFormOpen(true);
  }

  function openEdit(b: BatchItem) {
    setEditing(b);
    form.reset({
      name: b.name,
      courseId: b.course.id,
      teacherId: b.teacher?.id ?? "",
      scheduleDays: b.scheduleDays,
      startTime: b.startTime,
      endTime: b.endTime,
      room: b.room ?? "",
      maxCapacity: b.maxCapacity,
      startDate: b.startDate.slice(0, 10),
      status: b.status,
    });
    setFormOpen(true);
  }

  async function onSubmit(values: BatchFormValues) {
    if (!token) return;
    try {
      const payload = {
        ...values,
        teacherId: values.teacherId || null,
        room: values.room?.trim() || null,
      };
      if (editing) {
        await apiFetch(`/batches/${editing.id}`, {
          method: "PATCH",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.batches.updatedToast);
      } else {
        await apiFetch("/batches", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.batches.createdToast);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.batches.saveFailed));
    }
  }

  async function handleArchive() {
    if (!token || !archiveTarget) return;
    setArchiving(true);
    try {
      await apiFetch(`/batches/${archiveTarget.id}`, {
        method: "DELETE",
        token,
      });
      toast.success(t.batches.archivedToast(archiveTarget.name));
      setArchiveTarget(null);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.batches.archiveFailed));
    } finally {
      setArchiving(false);
    }
  }

  const stats = useMemo(() => {
    const active = batches.filter((b) => b.status === "ACTIVE").length;
    const capacity = batches.reduce((s, b) => s + b.maxCapacity, 0);
    const enrolled = batches.reduce((s, b) => s + b._count.studentBatches, 0);
    return { total: batches.length, active, capacity, enrolled };
  }, [batches]);

  const columns: DataTableColumn<BatchItem>[] = [
    {
      key: "batch",
      header: t.batches.colBatch,
      render: (b) => (
        <div>
          <Link
            href={`/batches/${b.id}`}
            className="font-medium text-indigo-600 hover:underline"
          >
            {b.name}
          </Link>
          <p className="font-mono text-xs text-slate-500">{b.code}</p>
        </div>
      ),
    },
    {
      key: "course",
      header: t.batches.colCourse,
      render: (b) => b.course.name,
    },
    {
      key: "teacher",
      header: t.batches.colLeadTeacher,
      render: (b) => b.teacher?.fullName || t.courses.unassigned,
    },
    {
      key: "schedule",
      header: t.batches.colSchedule,
      render: (b) => (
        <div className="text-xs text-slate-600">
          <p className="font-medium text-slate-800">{b.scheduleDays}</p>
          <p>
            {b.startTime}–{b.endTime} • {b.room || t.common.tba}
          </p>
        </div>
      ),
    },
    {
      key: "enrollment",
      header: t.batches.colSeats,
      render: (b) => (
        <span className="text-xs font-medium text-slate-700">
          {t.batches.seatsUsed(
            fmtNumber(b._count.studentBatches),
            fmtNumber(b.maxCapacity)
          )}
        </span>
      ),
    },
    {
      key: "status",
      header: t.common.status,
      render: (b) => <StatusBadge status={b.status} />,
    },
    {
      key: "actions",
      header: t.common.actions,
      className: "text-right",
      render: (b) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" asChild>
            <Link href={`/batches/${b.id}`}>
              <Eye className="h-3.5 w-3.5" />
              {t.nav.routine}
            </Link>
          </Button>
          {canEdit ? (
            <Button
              size="sm"
              variant="ghost"
              title={t.common.edit}
              onClick={() => openEdit(b)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          {isOwner ? (
            <Button
              size="sm"
              variant="ghost"
              title={t.common.archive}
              className="text-rose-600 hover:text-rose-700"
              onClick={() => setArchiveTarget(b)}
            >
              <Archive className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const occupiedPct =
    stats.capacity > 0 ? Math.round((stats.enrolled / stats.capacity) * 100) : 0;

  return (
    <RoleGuard
      allowedRoles={["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT"]}
    >
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title={t.batches.pageTitle}
            description={t.batches.pageDesc}
            actions={
              canEdit ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  {t.batches.createBatch}
                </Button>
              ) : null
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title={t.batches.totalBatches}
              value={fmtNumber(stats.total)}
              icon={Layers}
              tone="indigo"
            />
            <StatCard
              title={t.batches.activeCohorts}
              value={fmtNumber(stats.active)}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title={t.batches.enrolledSeats}
              value={fmtNumber(stats.enrolled)}
              icon={Users}
              tone="amber"
            />
            <StatCard
              title={t.batches.totalCapacity}
              value={fmtNumber(stats.capacity)}
              subtitle={t.batches.occupiedRate(fmtPercent(occupiedPct))}
              icon={Layers}
              tone="slate"
            />
          </div>

          {error ? (
            <ErrorState message={error} onRetry={() => void loadData()} />
          ) : (
            <DataTable
              data={batches}
              columns={columns}
              keyExtractor={(b) => b.id}
              isLoading={loading}
              searchPlaceholder={t.batches.searchPlaceholder}
              searchFilter={(b, q) =>
                b.name.toLowerCase().includes(q) ||
                b.code.toLowerCase().includes(q) ||
                b.course.name.toLowerCase().includes(q)
              }
              emptyTitle={t.batches.emptyTitle}
              emptyDescription={t.batches.emptyDesc}
              toolbarExtra={
                <div className="flex flex-wrap gap-2">
                  {courses.length > 0 ? (
                    <select
                      value={courseFilter}
                      onChange={(e) => setCourseFilter(e.target.value)}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                    >
                      <option value="ALL">{t.common.allCourses}</option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                  >
                    <option value="ALL">{t.common.allStatuses}</option>
                    <option value="ACTIVE">{statusLabel("ACTIVE")}</option>
                    <option value="UPCOMING">{statusLabel("UPCOMING")}</option>
                    <option value="COMPLETED">
                      {statusLabel("COMPLETED")}
                    </option>
                  </select>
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
                  ? `${t.batches.editModalTitle}: ${editing.name}`
                  : t.batches.createModalTitle}
              </DialogTitle>
              <DialogDescription>
                {editing ? editing.code : t.batches.modalDesc}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.batchName}
                  </label>
                  <Input
                    {...form.register("name")}
                    placeholder="HSC Science Evening C"
                  />
                  {form.formState.errors.name ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.name.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.course}
                  </label>
                  <select
                    {...form.register("courseId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="">{t.common.selectOption}</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {form.formState.errors.courseId ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.courseId.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.leadTeacher}
                  </label>
                  <select
                    {...form.register("teacherId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="">{t.courses.unassigned}</option>
                    {teachers.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.fullName} ({tr.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.scheduleDays}
                  </label>
                  <Input
                    {...form.register("scheduleDays")}
                    placeholder="Sat, Mon, Wed"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.startTime}
                  </label>
                  <Input type="time" {...form.register("startTime")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.endTime}
                  </label>
                  <Input type="time" {...form.register("endTime")} />
                  {form.formState.errors.endTime ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.endTime.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.room}
                  </label>
                  <Input {...form.register("room")} placeholder="Room 201" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.maxCapacity}
                  </label>
                  <Input type="number" {...form.register("maxCapacity")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.batches.startDate}
                  </label>
                  <Input type="date" {...form.register("startDate")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.common.status}
                  </label>
                  <select
                    {...form.register("status")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="ACTIVE">{statusLabel("ACTIVE")}</option>
                    <option value="UPCOMING">{statusLabel("UPCOMING")}</option>
                    <option value="COMPLETED">
                      {statusLabel("COMPLETED")}
                    </option>
                    <option value="ARCHIVED">{statusLabel("ARCHIVED")}</option>
                  </select>
                </div>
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
                      : t.batches.createModalTitle}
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
          title={t.batches.archiveTitle}
          description={t.batches.archiveDesc(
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
