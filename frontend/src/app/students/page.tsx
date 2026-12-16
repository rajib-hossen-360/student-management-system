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
  GraduationCap,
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
import { Badge } from "@/components/ui/badge";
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
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
import type { BatchItem, CourseItem, StudentItem } from "@/types/phase4";

interface StudentFormValues {
  fullName: string;
  phone: string;
  email: string;
  address?: string;
  gender: "MALE" | "FEMALE" | "OTHER" | "";
  dateOfBirth?: string;
  guardianName: string;
  guardianPhone: string;
  guardianRelation: string;
  admissionDate: string;
  primaryCourseId: string;
  status: "ACTIVE" | "INACTIVE" | "GRADUATED" | "DROPPED";
  avatarUrl?: string;
  guardianUserId?: string;
}

export default function StudentsPage() {
  const { user, token } = useAuth();
  const { t, fmtDate, fmtNumber, genderLabel, statusLabel, apiErrorMessage } =
    useLanguage();
  const canEdit =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";

  const studentFormSchema = useMemo(
    () =>
      z.object({
        fullName: z
          .string()
          .trim()
          .min(2, t.common.validation.required)
          .max(120),
        phone: z
          .string()
          .trim()
          .min(6, t.common.validation.required)
          .max(30),
        email: z
          .string()
          .trim()
          .email(t.common.validation.invalidEmail)
          .or(z.literal("")),
        address: z.string().trim().max(255).optional(),
        gender: z.enum(["MALE", "FEMALE", "OTHER", ""]),
        dateOfBirth: z.string().optional(),
        guardianName: z
          .string()
          .trim()
          .min(2, t.common.validation.required)
          .max(120),
        guardianPhone: z
          .string()
          .trim()
          .min(6, t.common.validation.required)
          .max(30),
        guardianRelation: z.string().trim().min(2).max(50),
        admissionDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, t.common.validation.invalidDate),
        primaryCourseId: z
          .string()
          .min(1, t.common.validation.selectCourse),
        status: z.enum(["ACTIVE", "INACTIVE", "GRADUATED", "DROPPED"]),
        avatarUrl: z
          .union([
            z.literal(""),
            z.string().trim().url(t.common.validation.validUrl),
          ])
          .optional(),
        guardianUserId: z.string().optional(),
      }),
    [t]
  );

  const [students, setStudents] = useState<StudentItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [guardianOptions, setGuardianOptions] = useState<
    Array<{ id: string; name: string; email: string }>
  >([]);

  const [courseFilter, setCourseFilter] = useState("ALL");
  const [batchFilter, setBatchFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentItem | null>(null);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [archiveTarget, setArchiveTarget] = useState<StudentItem | null>(null);
  const [archiving, setArchiving] = useState(false);

  const form = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      address: "",
      gender: "",
      dateOfBirth: "",
      guardianName: "",
      guardianPhone: "",
      guardianRelation: "Father",
      admissionDate: new Date().toISOString().slice(0, 10),
      primaryCourseId: "",
      status: "ACTIVE",
      avatarUrl: "",
      guardianUserId: "",
    },
  });

  const loadData = useCallback(async () => {
    if (
      !token ||
      !user ||
      !["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "GUARDIAN"].includes(
        user.role
      )
    )
      return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "200" });
      if (courseFilter !== "ALL") params.set("courseId", courseFilter);
      if (batchFilter !== "ALL") params.set("batchId", batchFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const reqs: [
        ReturnType<typeof apiFetch<StudentItem[]>>,
        ReturnType<typeof apiFetch<BatchItem[]>>,
        Promise<{ data: CourseItem[] }>,
        Promise<{ data: Array<{ id: string; name: string; email: string }> }>,
      ] = [
        apiFetch<StudentItem[]>(`/students?${params.toString()}`, { token }),
        apiFetch<BatchItem[]>("/batches?limit=100", { token }),
        user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF"
          ? apiFetch<CourseItem[]>("/courses?limit=100", { token })
          : Promise.resolve({ data: [] }),
        user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF"
          ? apiFetch<Array<{ id: string; name: string; email: string }>>(
              "/students/guardians/options",
              { token }
            )
          : Promise.resolve({ data: [] }),
      ];

      const [sRes, bRes, cRes, gRes] = await Promise.all(reqs);
      setStudents(sRes.data);
      setBatches(bRes.data);
      setCourses(cRes.data);
      setGuardianOptions(gRes.data);
    } catch (err) {
      setError({ err });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    token,
    courseFilter,
    batchFilter,
    statusFilter,
    user?.role,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setSelectedBatchIds([]);
    form.reset({
      fullName: "",
      phone: "+88018",
      email: "",
      address: "",
      gender: "MALE",
      dateOfBirth: "",
      guardianName: "",
      guardianPhone: "+88017",
      guardianRelation: "Father",
      admissionDate: new Date().toISOString().slice(0, 10),
      primaryCourseId: courses[0]?.id ?? "",
      status: "ACTIVE",
      avatarUrl: "",
      guardianUserId: "",
    });
    setFormOpen(true);
  }

  function openEdit(s: StudentItem) {
    setEditing(s);
    setSelectedBatchIds(s.studentBatches.map((sb) => sb.batch.id));
    form.reset({
      fullName: s.fullName,
      phone: s.phone,
      email: s.email ?? "",
      address: s.address ?? "",
      gender: s.gender ?? "",
      dateOfBirth: "",
      guardianName: s.guardianName,
      guardianPhone: s.guardianPhone,
      guardianRelation: s.guardianRelation,
      admissionDate: s.admissionDate.slice(0, 10),
      primaryCourseId: s.primaryCourse.id,
      status: s.status,
      avatarUrl: s.avatarUrl ?? "",
      guardianUserId: "",
    });
    setFormOpen(true);
  }

  function toggleBatch(batchId: string) {
    setSelectedBatchIds((prev) =>
      prev.includes(batchId)
        ? prev.filter((id) => id !== batchId)
        : [...prev, batchId]
    );
  }

  async function onSubmit(values: StudentFormValues) {
    if (!token) return;
    try {
      if (editing) {
        await apiFetch(`/students/${editing.id}`, {
          method: "PATCH",
          token,
          body: JSON.stringify({
            fullName: values.fullName,
            phone: values.phone,
            email: values.email || null,
            address: values.address?.trim() || null,
            gender: values.gender || null,
            guardianName: values.guardianName,
            guardianPhone: values.guardianPhone,
            guardianRelation: values.guardianRelation,
            admissionDate: values.admissionDate,
            primaryCourseId: values.primaryCourseId,
            status: values.status,
            avatarUrl: values.avatarUrl?.trim() || null,
          }),
        });
        toast.success(t.students.updatedToast);
      } else {
        await apiFetch("/students", {
          method: "POST",
          token,
          body: JSON.stringify({
            fullName: values.fullName,
            phone: values.phone,
            email: values.email || null,
            address: values.address?.trim() || null,
            gender: values.gender || null,
            dateOfBirth: values.dateOfBirth || null,
            guardianName: values.guardianName,
            guardianPhone: values.guardianPhone,
            guardianRelation: values.guardianRelation,
            admissionDate: values.admissionDate,
            primaryCourseId: values.primaryCourseId,
            status: values.status,
            avatarUrl: values.avatarUrl?.trim() || null,
            batchIds: selectedBatchIds,
            guardianUserId: values.guardianUserId || null,
          }),
        });
        toast.success(t.students.createdToast);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.students.saveFailed));
    }
  }

  async function handleArchive() {
    if (!token || !archiveTarget) return;
    setArchiving(true);
    try {
      await apiFetch(`/students/${archiveTarget.id}`, {
        method: "DELETE",
        token,
      });
      toast.success(t.students.archivedToast(archiveTarget.fullName));
      setArchiveTarget(null);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.students.archiveFailed));
    } finally {
      setArchiving(false);
    }
  }

  const stats = useMemo(() => {
    const active = students.filter((s) => s.status === "ACTIVE").length;
    const multiBatch = students.filter(
      (s) => s.studentBatches.length > 1
    ).length;
    const inactiveOrGrad = students.filter(
      (s) => s.status !== "ACTIVE"
    ).length;
    return { total: students.length, active, multiBatch, inactiveOrGrad };
  }, [students]);

  const columns: DataTableColumn<StudentItem>[] = [
    {
      key: "student",
      header: t.students.colStudent,
      render: (s) => (
        <div className="flex items-center gap-3">
          {s.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={s.avatarUrl}
              alt={s.fullName}
              className="h-8 w-8 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700 border border-indigo-100">
              {s.fullName
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")
                .toUpperCase()}
            </div>
          )}
          <div>
            <Link
              href={`/students/${s.id}`}
              className="font-medium text-indigo-600 hover:underline"
            >
              {s.fullName}
            </Link>
            <p className="font-mono text-xs text-slate-500">
              {s.studentCode} • {s.phone}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "course",
      header: t.students.colCourseBatches,
      render: (s) => (
        <div className="space-y-1">
          <p className="text-xs font-medium text-slate-800">
            {s.primaryCourse.name}
          </p>
          <div className="flex flex-wrap gap-1">
            {s.studentBatches.length === 0 ? (
              <span className="text-[11px] text-slate-400">
                {t.students.noBatchAssigned}
              </span>
            ) : (
              s.studentBatches.map((sb) => (
                <Badge key={sb.batch.id} variant="outline">
                  {sb.batch.code}
                </Badge>
              ))
            )}
          </div>
        </div>
      ),
    },
    {
      key: "guardian",
      header: t.students.colGuardian,
      render: (s) => (
        <div className="text-xs text-slate-600">
          <p className="font-medium text-slate-800">{s.guardianName}</p>
          <p>{s.guardianPhone}</p>
        </div>
      ),
    },
    {
      key: "admissionDate",
      header: t.students.colAdmitted,
      render: (s) => fmtDate(s.admissionDate),
    },
    {
      key: "status",
      header: t.common.status,
      render: (s) => <StatusBadge status={s.status} />,
    },
    {
      key: "actions",
      header: t.common.actions,
      className: "text-right",
      render: (s) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" asChild>
            <Link href={`/students/${s.id}`}>
              <Eye className="h-3.5 w-3.5" />
              {t.students.viewProfile}
            </Link>
          </Button>
          {canEdit ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => openEdit(s)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-rose-600 hover:text-rose-700"
                onClick={() => setArchiveTarget(s)}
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
    <RoleGuard
      allowedRoles={["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "GUARDIAN"]}
    >
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title={t.students.pageTitle}
            description={t.students.pageDesc}
            actions={
              canEdit ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  {t.students.addStudent}
                </Button>
              ) : null
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title={t.students.totalStudents}
              value={fmtNumber(stats.total)}
              icon={Users}
              tone="indigo"
            />
            <StatCard
              title={t.students.active}
              value={fmtNumber(stats.active)}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title={t.students.multiBatchEnrolled}
              value={fmtNumber(stats.multiBatch)}
              icon={Layers}
              tone="amber"
            />
            <StatCard
              title={t.students.inactiveGraduated}
              value={fmtNumber(stats.inactiveOrGrad)}
              icon={GraduationCap}
              tone="slate"
            />
          </div>

          {error ? (
            <ErrorState
              message={apiErrorMessage(error.err, t.students.loadFailed)}
              onRetry={() => void loadData()}
            />
          ) : (
            <DataTable
              data={students}
              columns={columns}
              keyExtractor={(s) => s.id}
              isLoading={loading}
              searchPlaceholder={t.students.searchPlaceholder}
              emptyTitle={t.students.emptyTitle}
              emptyDescription={t.students.emptyDesc}
              searchFilter={(s, q) =>
                s.fullName.toLowerCase().includes(q) ||
                s.studentCode.toLowerCase().includes(q) ||
                s.phone.toLowerCase().includes(q) ||
                s.guardianName.toLowerCase().includes(q)
              }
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
                    value={batchFilter}
                    onChange={(e) => setBatchFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                  >
                    <option value="ALL">{t.common.allBatches}</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
                  >
                    <option value="ALL">{t.common.allStatuses}</option>
                    <option value="ACTIVE">{statusLabel("ACTIVE")}</option>
                    <option value="INACTIVE">{statusLabel("INACTIVE")}</option>
                    <option value="GRADUATED">{statusLabel("GRADUATED")}</option>
                    <option value="DROPPED">{statusLabel("DROPPED")}</option>
                  </select>
                </div>
              }
            />
          )}
        </div>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editing
                  ? `${t.students.editModalTitle}: ${editing.fullName}`
                  : t.students.createModalTitle}
              </DialogTitle>
              <DialogDescription>
                {editing
                  ? t.dashboard.studentIdLabel(editing.studentCode)
                  : t.students.modalDesc}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.fullName}
                  </label>
                  <Input
                    placeholder={t.students.fullNamePlaceholder}
                    {...form.register("fullName")}
                  />
                  {form.formState.errors.fullName ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.fullName.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.phone}
                  </label>
                  <Input {...form.register("phone")} />
                  {form.formState.errors.phone ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.phone.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.email}
                  </label>
                  <Input type="email" {...form.register("email")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.gender}
                  </label>
                  <select
                    {...form.register("gender")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="">{t.students.selectGender}</option>
                    <option value="MALE">{genderLabel("MALE")}</option>
                    <option value="FEMALE">{genderLabel("FEMALE")}</option>
                    <option value="OTHER">{genderLabel("OTHER")}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.admissionDate}
                  </label>
                  <Input type="date" {...form.register("admissionDate")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.guardianName}
                  </label>
                  <Input {...form.register("guardianName")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.guardianPhone}
                  </label>
                  <Input {...form.register("guardianPhone")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.guardianRelation}
                  </label>
                  <Input {...form.register("guardianRelation")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.primaryCourse}
                  </label>
                  <select
                    {...form.register("primaryCourseId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="">{t.students.selectCourse}</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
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
                    <option value="INACTIVE">{statusLabel("INACTIVE")}</option>
                    <option value="GRADUATED">{statusLabel("GRADUATED")}</option>
                    <option value="DROPPED">{statusLabel("DROPPED")}</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.address}
                  </label>
                  <Input {...form.register("address")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.students.photoUrl}
                  </label>
                  <Input
                    {...form.register("avatarUrl")}
                    placeholder="https://example.com/photo.jpg"
                  />
                  {form.formState.errors.avatarUrl ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.avatarUrl.message}
                    </p>
                  ) : null}
                </div>
              </div>

              {!editing ? (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">
                      {t.students.assignBatches}
                    </label>
                    {batches.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        {t.students.noActiveBatches}
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2 rounded-lg border border-slate-200 p-3 max-h-36 overflow-y-auto">
                        {batches.map((b) => (
                          <label
                            key={b.id}
                            className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={selectedBatchIds.includes(b.id)}
                              onChange={() => toggleBatch(b.id)}
                              className="h-3.5 w-3.5 rounded border-slate-300"
                            />
                            <span className="truncate">
                              {b.name} ({fmtNumber(b._count.studentBatches)}/
                              {fmtNumber(b.maxCapacity)})
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  {guardianOptions.length > 0 ? (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">
                        {t.students.linkGuardianLabel}
                      </label>
                      <select
                        {...form.register("guardianUserId")}
                        className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                      >
                        <option value="">{t.students.noPortalLink}</option>
                        {guardianOptions.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name} ({g.email})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </>
              ) : null}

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
                      : t.students.registerStudent}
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
          title={t.students.archiveTitle}
          description={t.students.archiveDesc(
            archiveTarget?.fullName ?? "",
            archiveTarget?.studentCode ?? ""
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
