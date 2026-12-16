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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { BatchItem, TeacherItem } from "@/types/phase4";

const teacherSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Invalid email").or(z.literal("")),
  qualification: z.string().trim().min(2, "Qualification is required").max(160),
  subjectsText: z.string().trim().min(2, "Enter at least one subject"),
  bio: z.string().trim().max(500).optional(),
  joinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  status: z.enum(["ACTIVE", "INACTIVE", "ON_LEAVE"]),
});

type TeacherFormValues = z.infer<typeof teacherSchema>;

export default function TeachersPage() {
  const { user, token } = useAuth();
  const isOwner = user?.role === "CENTER_OWNER";

  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      const statusParam = statusFilter !== "ALL" ? `&status=${statusFilter}` : "";
      const [tRes, bRes] = await Promise.all([
        apiFetch<TeacherItem[]>(`/teachers?limit=100${statusParam}`, { token }),
        apiFetch<BatchItem[]>("/batches?limit=100", { token }),
      ]);
      setTeachers(tRes.data);
      setBatches(bRes.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load teachers"
      );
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

  function openEdit(t: TeacherItem) {
    setEditing(t);
    setSelectedBatchIds(t.batches.map((b) => b.id));
    form.reset({
      fullName: t.fullName,
      phone: t.phone,
      email: t.email ?? "",
      qualification: t.qualification,
      subjectsText: t.subjects.join(", "),
      bio: t.bio ?? "",
      joinDate: t.joinDate.slice(0, 10),
      status: t.status,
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
      form.setError("subjectsText", { message: "Enter at least one subject" });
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
        toast.success("Teacher profile updated");
      } else {
        await apiFetch("/teachers", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        toast.success("Teacher added with auto Employee ID");
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to save teacher"
      );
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
      toast.success(`${archiveTarget.fullName} archived`);
      setArchiveTarget(null);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to archive teacher"
      );
    } finally {
      setArchiving(false);
    }
  }

  const stats = useMemo(() => {
    const active = teachers.filter((t) => t.status === "ACTIVE").length;
    const onLeave = teachers.filter((t) => t.status === "ON_LEAVE").length;
    return { total: teachers.length, active, onLeave };
  }, [teachers]);

  const columns: DataTableColumn<TeacherItem>[] = [
    {
      key: "teacher",
      header: "Faculty Member",
      render: (t) => (
        <div>
          <p className="font-medium text-slate-900">{t.fullName}</p>
          <p className="font-mono text-xs text-slate-500">
            {t.employeeCode} • {t.phone}
          </p>
        </div>
      ),
    },
    {
      key: "qualification",
      header: "Qualification",
      render: (t) => (
        <span className="text-xs text-slate-700">{t.qualification}</span>
      ),
    },
    {
      key: "subjects",
      header: "Subjects",
      render: (t) => (
        <div className="flex flex-wrap gap-1">
          {t.subjects.map((sub) => (
            <Badge key={sub} variant="secondary">
              {sub}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: "batches",
      header: "Assigned Batches",
      render: (t) =>
        t.batches.length === 0 ? (
          <span className="text-xs text-slate-400">None assigned</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {t.batches.map((b) => (
              <Badge key={b.id} variant="outline">
                {b.code}
              </Badge>
            ))}
          </div>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (t) => <StatusBadge status={t.status} />,
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (t) => (
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="outline" asChild>
            <Link href={`/teachers/${t.id}`}>
              <Eye className="h-3.5 w-3.5" />
              Profile
            </Link>
          </Button>
          {isOwner ? (
            <>
              <Button size="sm" variant="ghost" onClick={() => openEdit(t)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-rose-600 hover:text-rose-700"
                onClick={() => setArchiveTarget(t)}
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
            title="Teacher Management"
            description="Faculty profiles, subject specializations, and primary batch assignments."
            actions={
              isOwner ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Add Teacher
                </Button>
              ) : null
            }
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Total Faculty"
              value={stats.total}
              icon={GraduationCap}
              tone="indigo"
            />
            <StatCard
              title="Active Teachers"
              value={stats.active}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title="On Leave"
              value={stats.onLeave}
              icon={Clock}
              tone="amber"
            />
          </div>

          {error ? (
            <ErrorState message={error} onRetry={() => void loadData()} />
          ) : (
            <DataTable
              data={teachers}
              columns={columns}
              keyExtractor={(t) => t.id}
              isLoading={loading}
              searchPlaceholder="Search teacher name, ID, subject, or phone..."
              searchFilter={(t, q) =>
                t.fullName.toLowerCase().includes(q) ||
                t.employeeCode.toLowerCase().includes(q) ||
                t.phone.toLowerCase().includes(q) ||
                t.subjects.some((s) => s.toLowerCase().includes(q))
              }
              toolbarExtra={
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="ON_LEAVE">On Leave</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              }
            />
          )}
        </div>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editing ? "Edit Teacher Profile" : "Add New Teacher"}
              </DialogTitle>
              <DialogDescription>
                {editing
                  ? `Editing ${editing.employeeCode}`
                  : "Employee code (TCH-XXX) will be generated automatically."}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Full Name *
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
                    Phone *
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
                    Email
                  </label>
                  <Input type="email" {...form.register("email")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Join Date *
                  </label>
                  <Input type="date" {...form.register("joinDate")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Qualification *
                  </label>
                  <Input
                    {...form.register("qualification")}
                    placeholder="e.g. M.Sc. in Physics, DU"
                  />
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
                    <option value="ON_LEAVE">On Leave</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Subjects (comma-separated) *
                </label>
                <Input
                  {...form.register("subjectsText")}
                  placeholder="Physics, Higher Math"
                />
                {form.formState.errors.subjectsText ? (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.subjectsText.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700">
                  Assign Lead Batches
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
                  Bio / Notes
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
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting
                    ? "Saving..."
                    : editing
                      ? "Save Changes"
                      : "Add Teacher"}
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
          title="Archive Teacher?"
          description={`Archiving ${archiveTarget?.fullName} marks their faculty profile inactive while preserving historical class routines.`}
          confirmLabel="Archive"
          variant="destructive"
          isPending={archiving}
          onConfirm={handleArchive}
        />
      </AppShell>
    </RoleGuard>
  );
}
