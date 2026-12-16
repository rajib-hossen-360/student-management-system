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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { BatchItem, CourseItem, TeacherItem } from "@/types/phase4";

const batchSchema = z
  .object({
    name: z.string().trim().min(2, "Batch name is required").max(120),
    courseId: z.string().min(1, "Course is required"),
    teacherId: z.string().optional(),
    scheduleDays: z.string().trim().min(2, "Schedule days required"),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm"),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm"),
    room: z.string().trim().max(60).optional(),
    maxCapacity: z.coerce.number().int().min(1).max(500),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
    status: z.enum(["UPCOMING", "ACTIVE", "COMPLETED", "ARCHIVED"]),
  })
  .refine((v) => v.startTime < v.endTime, {
    message: "End time must be after start time",
    path: ["endTime"],
  });

type BatchFormValues = z.infer<typeof batchSchema>;

export default function BatchesPage() {
  const { user, token } = useAuth();
  const canEdit =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";
  const isOwner = user?.role === "CENTER_OWNER";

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
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load batches"
      );
    } finally {
      setLoading(false);
    }
  }, [token, user, courseFilter, statusFilter, canEdit]);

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
        toast.success("Batch updated successfully");
      } else {
        await apiFetch("/batches", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        toast.success("Batch created with auto Batch Code");
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to save batch"
      );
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
      toast.success(`${archiveTarget.name} archived`);
      setArchiveTarget(null);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to archive batch"
      );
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
      header: "Batch",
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
      header: "Course",
      render: (b) => b.course.name,
    },
    {
      key: "teacher",
      header: "Lead Teacher",
      render: (b) => b.teacher?.fullName || "Unassigned",
    },
    {
      key: "schedule",
      header: "Schedule",
      render: (b) => (
        <div className="text-xs text-slate-600">
          <p className="font-medium text-slate-800">{b.scheduleDays}</p>
          <p>
            {b.startTime}–{b.endTime} • {b.room || "TBA"}
          </p>
        </div>
      ),
    },
    {
      key: "enrollment",
      header: "Seats",
      render: (b) => (
        <span className="text-xs font-medium text-slate-700">
          {b._count.studentBatches} / {b.maxCapacity}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (b) => <StatusBadge status={b.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (b) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" asChild>
            <Link href={`/batches/${b.id}`}>
              <Eye className="h-3.5 w-3.5" />
              Routine
            </Link>
          </Button>
          {canEdit ? (
            <Button size="sm" variant="ghost" onClick={() => openEdit(b)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          {isOwner ? (
            <Button
              size="sm"
              variant="ghost"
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

  return (
    <RoleGuard
      allowedRoles={["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT"]}
    >
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title="Batches & Class Routine"
            description="Manage cohorts, teacher assignments, seat capacity, and weekly timetables."
            actions={
              canEdit ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Create Batch
                </Button>
              ) : null
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Visible Batches"
              value={stats.total}
              icon={Layers}
              tone="indigo"
            />
            <StatCard
              title="Active Batches"
              value={stats.active}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title="Total Enrollments"
              value={stats.enrolled}
              icon={Users}
              tone="amber"
            />
            <StatCard
              title="Seat Capacity"
              value={stats.capacity}
              subtitle={`${
                stats.capacity > 0
                  ? Math.round((stats.enrolled / stats.capacity) * 100)
                  : 0
              }% occupied`}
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
              searchPlaceholder="Search batch name, code, or room..."
              searchFilter={(b, q) =>
                b.name.toLowerCase().includes(q) ||
                b.code.toLowerCase().includes(q) ||
                b.course.name.toLowerCase().includes(q)
              }
              toolbarExtra={
                <div className="flex flex-wrap gap-2">
                  {courses.length > 0 ? (
                    <select
                      value={courseFilter}
                      onChange={(e) => setCourseFilter(e.target.value)}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                    >
                      <option value="ALL">All Courses</option>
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
                    <option value="ALL">All Statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="UPCOMING">Upcoming</option>
                    <option value="COMPLETED">Completed</option>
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
                {editing ? `Edit ${editing.name}` : "Create New Batch"}
              </DialogTitle>
              <DialogDescription>
                {editing
                  ? `Batch Code: ${editing.code}`
                  : "Batch code (BCH-XXX) will be generated automatically."}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Batch Name *
                  </label>
                  <Input
                    {...form.register("name")}
                    placeholder="e.g. HSC Science Evening C"
                  />
                  {form.formState.errors.name ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.name.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Course *
                  </label>
                  <select
                    {...form.register("courseId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="">Select course...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Lead Teacher
                  </label>
                  <select
                    {...form.register("teacherId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="">Unassigned</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} ({t.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Schedule Days *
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
                    Start *
                  </label>
                  <Input type="time" {...form.register("startTime")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    End *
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
                    Room
                  </label>
                  <Input {...form.register("room")} placeholder="Room 201" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Capacity
                  </label>
                  <Input type="number" {...form.register("maxCapacity")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Start Date *
                  </label>
                  <Input type="date" {...form.register("startDate")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Status
                  </label>
                  <select
                    {...form.register("status")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="UPCOMING">Upcoming</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting
                    ? "Saving..."
                    : editing
                      ? "Save Changes"
                      : "Create Batch"}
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
          title="Archive Batch?"
          description={`Archiving ${archiveTarget?.name} removes it from active batch rosters while preserving attendance and examination records.`}
          confirmLabel="Archive"
          variant="destructive"
          isPending={archiving}
          onConfirm={handleArchive}
        />
      </AppShell>
    </RoleGuard>
  );
}
