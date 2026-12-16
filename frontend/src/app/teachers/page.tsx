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
  Clock,
  Eye,
  GraduationCap,
  Pencil,
  Plus,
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
import type { BatchItem, TeacherItem } from "@/types/phase4";

interface TeacherFormValues {
  fullName: string;
  phone: string;
  email: string;
  qualification: string;
  subjectsText: string;
  bio?: string;
  joinDate: string;
  status: "ACTIVE" | "INACTIVE" | "ON_LEAVE";
}

export default function TeachersPage() {
  const { user, token } = useAuth();
  const { t, fmtNumber, statusLabel, apiErrorMessage } = useLanguage();
  const isOwner = user?.role === "CENTER_OWNER";

  const teacherSchema = useMemo(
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
        qualification: z
          .string()
          .trim()
          .min(2, t.common.validation.required)
          .max(160),
        subjectsText: z.string().trim().min(2, t.common.validation.required),
        bio: z.string().trim().max(500).optional(),
        joinDate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, t.common.validation.invalidDate),
        status: z.enum(["ACTIVE", "INACTIVE", "ON_LEAVE"]),
      }),
    [t]
  );

  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TeacherItem | null>(null);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [archiveTarget, setArchiveTarget] = useState<TeacherItem | null>(null);
  const [archiving, setArchiving] = useState(false);

  const form = useForm<TeacherFormValues>({
    resolver: zodResolver(teacherSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      qualification: "",
      subjectsText: "",
      bio: "",
      joinDate: "2026-12-16",
      status: "ACTIVE",
    },
  });

  const loadData = useCallback(async () => {
    if (!token || !user || !["CENTER_OWNER", "ADMIN_STAFF"].includes(user.role))
      return;
    setLoading(true);
    setError(null);
    try {
      const statusParam =
        statusFilter !== "ALL" ? `&status=${statusFilter}` : "";
      const [tRes, bRes] = await Promise.all([
        apiFetch<TeacherItem[]>(`/teachers?limit=100${statusParam}`, { token }),
        apiFetch<BatchItem[]>("/batches?limit=100", { token }),
      ]);
      setTeachers(tRes.data);
      setBatches(bRes.data);
    } catch (err) {
      setError({ err });
    } finally {
      setLoading(false);
    }
  }, [token, user, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setSelectedBatchIds([]);
    form.reset({
      fullName: "",
      phone: "+88017",
      email: "",
      qualification: "",
      subjectsText: "",
      bio: "",
      joinDate: new Date().toISOString().slice(0, 10),
      status: "ACTIVE",
    });
    setFormOpen(true);
  }

  function openEdit(teacher: TeacherItem) {
    setEditing(teacher);
    setSelectedBatchIds(teacher.batches.map((b) => b.id));
    form.reset({
      fullName: teacher.fullName,
      phone: teacher.phone,
      email: teacher.email ?? "",
      qualification: teacher.qualification,
      subjectsText: teacher.subjects.join(", "),
      bio: teacher.bio ?? "",
      joinDate: teacher.joinDate.slice(0, 10),
      status: teacher.status,
    });
    setFormOpen(true);
  }

  function toggleBatch(id: string) {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function onSubmit(values: TeacherFormValues) {
    if (!token) return;
    const subjects = values.subjectsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjects.length === 0) {
      form.setError("subjectsText", { message: t.common.validation.required });
      return;
    }

    try {
      const payload = {
        fullName: values.fullName,
        phone: values.phone,
        email: values.email ? values.email : null,
        qualification: values.qualification,
        subjects,
        bio: values.bio?.trim() || null,
        joinDate: values.joinDate,
        status: values.status,
        assignedBatchIds: selectedBatchIds,
      };
      if (editing) {
        await apiFetch(`/teachers/${editing.id}`, {
          method: "PATCH",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.teachers.updatedToast);
      } else {
        await apiFetch("/teachers", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.teachers.createdToast);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.teachers.saveFailed));
    }
  }

  async function handleArchive() {
    if (!token || !archiveTarget) return;
    setArchiving(true);
    try {
      await apiFetch(`/teachers/${archiveTarget.id}`, {
        method: "DELETE",
        token,
      });
      toast.success(t.teachers.archivedToast(archiveTarget.fullName));
      setArchiveTarget(null);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.teachers.archiveFailed));
    } finally {
      setArchiving(false);
    }
  }

  const stats = useMemo(() => {
    const active = teachers.filter((item) => item.status === "ACTIVE").length;
    const onLeave = teachers.filter(
      (item) => item.status !== "ACTIVE"
    ).length;
    return { total: teachers.length, active, onLeave };
  }, [teachers]);

  const columns: DataTableColumn<TeacherItem>[] = [
    {
      key: "teacher",
      header: t.teachers.colFacultyMember,
      render: (item) => (
        <div>
          <p className="font-medium text-slate-900">{item.fullName}</p>
          <p className="font-mono text-xs text-slate-500">
            {item.employeeCode} • {item.phone}
          </p>
        </div>
      ),
    },
    {
      key: "qualification",
      header: t.teachers.colQualification,
      render: (item) => (
        <span className="text-xs text-slate-700">{item.qualification}</span>
      ),
    },
    {
      key: "subjects",
      header: t.teachers.colSubjects,
      render: (item) => (
        <div className="flex flex-wrap gap-1">
          {item.subjects.map((sub) => (
            <Badge key={sub} variant="secondary">
              {sub}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: "batches",
      header: t.teachers.colAssignedBatches,
      render: (item) =>
        item.batches.length === 0 ? (
          <span className="text-xs text-slate-400">
            {t.common.noneSelected}
          </span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {item.batches.map((b) => (
              <Badge key={b.id} variant="outline">
                {b.code}
              </Badge>
            ))}
          </div>
        ),
    },
    {
      key: "status",
      header: t.common.status,
      render: (item) => <StatusBadge status={item.status} />,
    },
    {
      key: "actions",
      header: t.common.actions,
      className: "text-right",
      render: (item) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" asChild>
            <Link href={`/teachers/${item.id}`}>
              <Eye className="h-3.5 w-3.5" />
              {t.common.profile}
            </Link>
          </Button>
          {isOwner ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => openEdit(item)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-rose-600 hover:text-rose-700"
                onClick={() => setArchiveTarget(item)}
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
            title={t.teachers.pageTitle}
            description={t.teachers.pageDesc}
            actions={
              isOwner ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  {t.teachers.addTeacher}
                </Button>
              ) : null
            }
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title={t.teachers.totalTeachers}
              value={fmtNumber(stats.total)}
              icon={GraduationCap}
              tone="indigo"
            />
            <StatCard
              title={t.teachers.activeFaculty}
              value={fmtNumber(stats.active)}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title={t.teachers.onLeaveInactive}
              value={fmtNumber(stats.onLeave)}
              icon={Clock}
              tone="amber"
            />
          </div>

          {error ? (
            <ErrorState
              message={apiErrorMessage(error.err, t.teachers.loadFailed)}
              onRetry={() => void loadData()}
            />
          ) : (
            <DataTable
              data={teachers}
              columns={columns}
              keyExtractor={(item) => item.id}
              isLoading={loading}
              searchPlaceholder={t.teachers.searchPlaceholder}
              emptyTitle={t.teachers.emptyTitle}
              emptyDescription={t.teachers.emptyDesc}
              searchFilter={(item, q) =>
                item.fullName.toLowerCase().includes(q) ||
                item.employeeCode.toLowerCase().includes(q) ||
                item.phone.toLowerCase().includes(q) ||
                item.subjects.some((s) => s.toLowerCase().includes(q))
              }
              toolbarExtra={
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">{t.common.allStatuses}</option>
                  <option value="ACTIVE">{statusLabel("ACTIVE")}</option>
                  <option value="ON_LEAVE">{statusLabel("ON_LEAVE")}</option>
                  <option value="INACTIVE">{statusLabel("INACTIVE")}</option>
                </select>
              }
            />
          )}
        </div>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editing
                  ? t.teachers.editModalTitle
                  : t.teachers.createModalTitle}
              </DialogTitle>
              <DialogDescription>
                {editing ? editing.employeeCode : t.teachers.modalDesc}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.teachers.fullName}
                  </label>
                  <Input {...form.register("fullName")} />
                  {form.formState.errors.fullName ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.fullName.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.teachers.phone}
                  </label>
                  <Input {...form.register("phone")} />
                  {form.formState.errors.phone ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.phone.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.teachers.email}
                  </label>
                  <Input type="email" {...form.register("email")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.teachers.joinDate}
                  </label>
                  <Input type="date" {...form.register("joinDate")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.teachers.qualification}
                  </label>
                  <Input
                    {...form.register("qualification")}
                    placeholder={t.teachers.qualificationPlaceholder}
                  />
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
                    <option value="ON_LEAVE">{statusLabel("ON_LEAVE")}</option>
                    <option value="INACTIVE">{statusLabel("INACTIVE")}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.teachers.subjectsLabel}
                </label>
                <Input
                  {...form.register("subjectsText")}
                  placeholder={t.teachers.subjectsPlaceholder}
                />
                {form.formState.errors.subjectsText ? (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.subjectsText.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700">
                  {t.teachers.assignLeadBatches}
                </label>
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
                        {b.name} ({b.code})
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.teachers.bioLabel}
                </label>
                <textarea
                  rows={2}
                  {...form.register("bio")}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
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
                      : t.teachers.addTeacher}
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
          title={t.teachers.archiveTitle}
          description={t.teachers.archiveDesc(
            archiveTarget?.fullName ?? "",
            archiveTarget?.employeeCode ?? ""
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
