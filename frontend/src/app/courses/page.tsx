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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatCurrency } from "@/lib/formatters";
import type { CourseItem } from "@/types/phase4";

const courseSchema = z.object({
  code: z.string().trim().min(2, "Code is required").max(40),
  name: z.string().trim().min(2, "Course name is required").max(120),
  category: z.string().trim().min(2, "Category is required").max(80),
  description: z.string().trim().max(1000).optional(),
  durationMonths: z.coerce.number().int().min(1).max(60),
  monthlyFee: z.coerce.number().min(0).max(1000000),
  admissionFee: z.coerce.number().min(0).max(1000000),
  isActive: z.boolean(),
});

type CourseFormValues = z.infer<typeof courseSchema>;

export default function CoursesPage() {
  const { user, token } = useAuth();
  const isOwner = user?.role === "CENTER_OWNER";

  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CourseItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CourseItem | null>(null);
  const [archiving, setArchiving] = useState(false);

  const form = useForm<CourseFormValues>({
    resolver: zodResolver(courseSchema),
    defaultValues: {
      code: "",
      name: "",
      category: "Academic (Class 9–10)",
      description: "",
      durationMonths: 10,
      monthlyFee: 2500,
      admissionFee: 1500,
      isActive: true,
    },
  });

  const loadCourses = useCallback(async () => {
    if (!token || !user || !["CENTER_OWNER", "ADMIN_STAFF"].includes(user.role))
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
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load courses"
      );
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
      category: "Academic (Class 9–10)",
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
        toast.success("Course updated successfully");
      } else {
        await apiFetch("/courses", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        toast.success("Course created successfully");
      }
      setFormOpen(false);
      await loadCourses();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to save course"
      );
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
      toast.success(`${archiveTarget.name} archived`);
      setArchiveTarget(null);
      await loadCourses();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Cannot archive course"
      );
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
      header: "Course",
      render: (c) => (
        <div>
          <p className="font-medium text-slate-900">{c.name}</p>
          <p className="font-mono text-xs text-slate-500">{c.code}</p>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (c) => c.category,
    },
    {
      key: "duration",
      header: "Duration",
      render: (c) => `${c.durationMonths} months`,
    },
    {
      key: "fees",
      header: "Fee Structure",
      render: (c) => (
        <div className="text-xs">
          <p className="font-semibold text-slate-900">
            {formatCurrency(c.monthlyFee)}/mo
          </p>
          <p className="text-slate-500">
            Admission: {formatCurrency(c.admissionFee)}
          </p>
        </div>
      ),
    },
    {
      key: "counts",
      header: "Enrollment",
      render: (c) => (
        <span className="text-xs text-slate-600">
          {c._count?.batches ?? 0} batches • {c._count?.primaryStudents ?? 0}{" "}
          students
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (c) => (
        <StatusBadge status={c.isActive ? "ACTIVE" : "INACTIVE"} />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (c) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" asChild>
            <Link href={`/courses/${c.id}`}>
              <Eye className="h-3.5 w-3.5" />
              View
            </Link>
          </Button>
          {isOwner ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => openEdit(c)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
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
            title="Course Management"
            description="Configure academic and admission programs, duration, and tuition fee structures."
            actions={
              isOwner ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add Course
                </Button>
              ) : null
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total Courses"
              value={stats.total}
              icon={BookOpen}
              tone="indigo"
            />
            <StatCard
              title="Active Programs"
              value={stats.active}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title="Associated Batches"
              value={stats.batches}
              icon={Layers}
              tone="amber"
            />
            <StatCard
              title="Primary Enrollments"
              value={stats.students}
              icon={Users}
              tone="slate"
            />
          </div>

          {error ? (
            <ErrorState message={error} onRetry={() => void loadCourses()} />
          ) : (
            <DataTable
              data={courses}
              columns={columns}
              keyExtractor={(c) => c.id}
              isLoading={loading}
              searchPlaceholder="Search course name, code, or category..."
              searchFilter={(c, q) =>
                c.name.toLowerCase().includes(q) ||
                c.code.toLowerCase().includes(q) ||
                c.category.toLowerCase().includes(q)
              }
              toolbarExtra={
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {(["all", "active", "inactive"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`rounded-md px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                        statusFilter === s
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      {s}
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
                {editing ? "Edit Course" : "Create New Course"}
              </DialogTitle>
              <DialogDescription>
                Define course pricing and academic duration.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Course Code *
                  </label>
                  <Input
                    {...form.register("code")}
                    placeholder="e.g. HSC-SCI-2027"
                  />
                  {form.formState.errors.code ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.code.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Category *
                  </label>
                  <Input
                    {...form.register("category")}
                    placeholder="e.g. Academic (Class 11–12)"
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
                  Course Name *
                </label>
                <Input
                  {...form.register("name")}
                  placeholder="e.g. HSC Science Intensive"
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
                    Duration (Months)
                  </label>
                  <Input
                    type="number"
                    {...form.register("durationMonths")}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Monthly Fee (৳)
                  </label>
                  <Input type="number" {...form.register("monthlyFee")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Admission Fee (৳)
                  </label>
                  <Input type="number" {...form.register("admissionFee")} />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  rows={3}
                  {...form.register("description")}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Syllabus highlights and target exam coverage..."
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  {...form.register("isActive")}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Course is active and open for enrollment
              </label>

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
                      : "Create Course"}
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
          title="Archive Course?"
          description={`Archiving "${archiveTarget?.name}" hides it from active catalogs while preserving historical student fee and exam records.`}
          confirmLabel="Archive"
          variant="destructive"
          isPending={archiving}
          onConfirm={handleArchive}
        />
      </AppShell>
    </RoleGuard>
  );
}
