"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Plus, Save, Trash2, UserMinus, UserPlus } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import {
  DashboardSkeleton,
  EmptyState,
  ErrorState,
} from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDate } from "@/lib/formatters";
import type {
  BatchDetail,
  RoutineEntryItem,
  StudentItem,
  TeacherItem,
} from "@/types/phase4";

const DAYS: RoutineEntryItem["dayOfWeek"][] = [
  "SATURDAY",
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
];

export default function BatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, token } = useAuth();
  const canEdit =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";

  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [allStudents, setAllStudents] = useState<StudentItem[]>([]);
  const [routineDraft, setRoutineDraft] = useState<RoutineEntryItem[]>([]);
  const [savingRoutine, setSavingRoutine] = useState(false);

  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<{
    id: string;
    fullName: string;
    studentCode: string;
  } | null>(null);
  const [removing, setRemoving] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBatch = useCallback(async () => {
    if (
      !token ||
      !id ||
      !user ||
      !["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT"].includes(
        user.role
      )
    )
      return;
    setLoading(true);
    setError(null);
    try {
      const [bRes, tRes, sRes] = await Promise.all([
        apiFetch<BatchDetail>(`/batches/${id}`, { token }),
        canEdit
          ? apiFetch<TeacherItem[]>("/teachers?limit=100", { token })
          : Promise.resolve({ data: [] as TeacherItem[] }),
        canEdit
          ? apiFetch<StudentItem[]>("/students?limit=200&status=ACTIVE", { token })
          : Promise.resolve({ data: [] as StudentItem[] }),
      ]);
      setBatch(bRes.data);
      setTeachers(tRes.data);
      setAllStudents(sRes.data);
      setRoutineDraft(
        bRes.data.classRoutines.map((r) => ({
          dayOfWeek: r.dayOfWeek,
          startTime: r.startTime,
          endTime: r.endTime,
          subject: r.subject,
          teacherId: r.teacherId ?? null,
          room: r.room ?? "",
        }))
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load batch"
      );
    } finally {
      setLoading(false);
    }
  }, [token, id, canEdit]);

  useEffect(() => {
    void loadBatch();
  }, [loadBatch]);

  function addRoutineRow() {
    setRoutineDraft((prev) => [
      ...prev,
      {
        dayOfWeek: "SATURDAY",
        startTime: batch?.startTime ?? "09:00",
        endTime: batch?.endTime ?? "10:30",
        subject: "",
        teacherId: batch?.teacher?.id ?? null,
        room: batch?.room ?? "",
      },
    ]);
  }

  function updateRow(idx: number, patch: Partial<RoutineEntryItem>) {
    setRoutineDraft((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  }

  function removeRow(idx: number) {
    setRoutineDraft((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSaveRoutine() {
    if (!token || !batch) return;
    for (const r of routineDraft) {
      if (!r.subject.trim()) {
        toast.error("Every routine slot must have a subject");
        return;
      }
      if (r.startTime >= r.endTime) {
        toast.error(`Invalid time slot on ${r.dayOfWeek}`);
        return;
      }
    }
    setSavingRoutine(true);
    try {
      await apiFetch(`/batches/${batch.id}/routine`, {
        method: "PUT",
        token,
        body: JSON.stringify({
          entries: routineDraft.map((r) => ({
            dayOfWeek: r.dayOfWeek,
            startTime: r.startTime,
            endTime: r.endTime,
            subject: r.subject.trim(),
            teacherId: r.teacherId || null,
            room: r.room?.trim() || null,
          })),
        }),
      });
      toast.success("Class routine saved");
      await loadBatch();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Routine conflict detected"
      );
    } finally {
      setSavingRoutine(false);
    }
  }

  async function handleAssignStudents() {
    if (!token || !batch || selectedStudentIds.length === 0) return;
    setAssigning(true);
    try {
      const res = await apiFetch<{ assignedCount: number }>(
        `/batches/${batch.id}/students`,
        {
          method: "POST",
          token,
          body: JSON.stringify({ studentIds: selectedStudentIds }),
        }
      );
      toast.success(`Assigned ${res.data.assignedCount} student(s)`);
      setAssignOpen(false);
      setSelectedStudentIds([]);
      await loadBatch();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to assign students"
      );
    } finally {
      setAssigning(false);
    }
  }

  async function handleRemoveStudent() {
    if (!token || !batch || !removeTarget) return;
    setRemoving(true);
    try {
      await apiFetch(`/students/${removeTarget.id}/batches/${batch.id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify({ status: "DROPPED" }),
      });
      toast.success(`Removed ${removeTarget.fullName} from ${batch.name}`);
      setRemoveTarget(null);
      await loadBatch();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to remove student"
      );
    } finally {
      setRemoving(false);
    }
  }

  const enrolledSet = new Set(
    batch?.studentBatches.map((sb) => sb.student.id) ?? []
  );
  const availableStudents = allStudents.filter((s) => !enrolledSet.has(s.id));

  return (
    <RoleGuard
      allowedRoles={["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT"]}
    >
      <AppShell>
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadBatch()} />
        ) : batch ? (
          <div className="space-y-6">
            <PageHeader
              title={batch.name}
              description={`${batch.code} • ${batch.course.name} • ${batch.scheduleDays} (${batch.startTime}–${batch.endTime})`}
              actions={
                <Button variant="outline" asChild>
                  <Link href="/batches">
                    <ArrowLeft className="h-4 w-4" />
                    All Batches
                  </Link>
                </Button>
              }
            />

            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle>Batch Overview</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status</span>
                    <StatusBadge status={batch.status} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Lead Teacher</span>
                    <span className="font-medium">
                      {batch.teacher?.fullName || "Unassigned"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Room</span>
                    <span className="font-medium">{batch.room || "TBA"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Start Date</span>
                    <span className="font-medium">
                      {formatDate(batch.startDate)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle>Capacity & Enrollment Tracking</CardTitle>
                  <CardDescription>
                    {batch._count.studentBatches} of {batch.maxCapacity} seats
                    occupied
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (batch._count.studentBatches / batch.maxCapacity) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                    <span>
                      Available Seats:{" "}
                      <strong>
                        {Math.max(
                          0,
                          batch.maxCapacity - batch._count.studentBatches
                        )}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      Schedule: <strong>{batch.scheduleDays}</strong>
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Class Routine Management */}
            <Card>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Class Routine</CardTitle>
                  <CardDescription>
                    Prevents intra-batch overlaps and cross-batch teacher
                    conflicts
                  </CardDescription>
                </div>
                {canEdit ? (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={addRoutineRow}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Slot
                    </Button>
                    <Button
                      size="sm"
                      disabled={savingRoutine}
                      onClick={() => void handleSaveRoutine()}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingRoutine ? "Saving..." : "Save Routine"}
                    </Button>
                  </div>
                ) : null}
              </CardHeader>
              <CardContent>
                {routineDraft.length === 0 ? (
                  <EmptyState
                    title="No routine slots configured"
                    description="Add weekly class schedule entries for this batch."
                  />
                ) : canEdit ? (
                  <div className="space-y-3">
                    {routineDraft.map((row, idx) => (
                      <div
                        key={idx}
                        className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-12 items-center"
                      >
                        <select
                          value={row.dayOfWeek}
                          onChange={(e) =>
                            updateRow(idx, {
                              dayOfWeek: e.target
                                .value as RoutineEntryItem["dayOfWeek"],
                            })
                          }
                          className="sm:col-span-2 h-9 rounded-md border border-slate-200 px-2 text-xs"
                        >
                          {DAYS.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                        <Input
                          type="time"
                          value={row.startTime}
                          onChange={(e) =>
                            updateRow(idx, { startTime: e.target.value })
                          }
                          className="sm:col-span-2 text-xs"
                        />
                        <Input
                          type="time"
                          value={row.endTime}
                          onChange={(e) =>
                            updateRow(idx, { endTime: e.target.value })
                          }
                          className="sm:col-span-2 text-xs"
                        />
                        <Input
                          value={row.subject}
                          onChange={(e) =>
                            updateRow(idx, { subject: e.target.value })
                          }
                          placeholder="Subject"
                          className="sm:col-span-2 text-xs"
                        />
                        <select
                          value={row.teacherId ?? ""}
                          onChange={(e) =>
                            updateRow(idx, {
                              teacherId: e.target.value || null,
                            })
                          }
                          className="sm:col-span-2 h-9 rounded-md border border-slate-200 px-2 text-xs"
                        >
                          <option value="">Any teacher</option>
                          {teachers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.fullName}
                            </option>
                          ))}
                        </select>
                        <div className="sm:col-span-2 flex gap-1.5">
                          <Input
                            value={row.room ?? ""}
                            onChange={(e) =>
                              updateRow(idx, { room: e.target.value })
                            }
                            placeholder="Room"
                            className="text-xs"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="text-rose-600 shrink-0"
                            onClick={() => removeRow(idx)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Day</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Subject</TableHead>
                        <TableHead>Teacher</TableHead>
                        <TableHead>Room</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {batch.classRoutines.map((r, idx) => (
                        <TableRow key={r.id ?? idx}>
                          <TableCell className="font-medium">
                            {r.dayOfWeek}
                          </TableCell>
                          <TableCell>
                            {r.startTime}–{r.endTime}
                          </TableCell>
                          <TableCell>{r.subject}</TableCell>
                          <TableCell>{r.teacher?.fullName || "—"}</TableCell>
                          <TableCell>{r.room || "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Enrolled Students Roster (hidden from STUDENT role for classmate privacy) */}
            {user?.role !== "STUDENT" ? (
              <Card className="overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>
                      Enrolled Students ({batch.studentBatches.length})
                    </CardTitle>
                  </div>
                  {canEdit ? (
                    <Button
                      size="sm"
                      onClick={() => setAssignOpen(true)}
                      disabled={availableStudents.length === 0}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Assign Students
                    </Button>
                  ) : null}
                </CardHeader>
                {batch.studentBatches.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title="No students enrolled"
                      description="Assign students to this batch to begin tracking attendance."
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Student</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Guardian Phone</TableHead>
                        <TableHead>Status</TableHead>
                        {canEdit ? (
                          <TableHead className="text-right">Action</TableHead>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {batch.studentBatches.map((sb) => (
                        <TableRow key={sb.id}>
                          <TableCell>
                            <Link
                              href={`/students/${sb.student.id}`}
                              className="font-medium text-indigo-600 hover:underline"
                            >
                              {sb.student.fullName}
                            </Link>
                            <p className="font-mono text-xs text-slate-500">
                              {sb.student.studentCode}
                            </p>
                          </TableCell>
                          <TableCell className="text-xs">
                            {sb.student.phone}
                          </TableCell>
                          <TableCell className="text-xs">
                            {sb.student.guardianPhone}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={sb.student.status} />
                          </TableCell>
                          {canEdit ? (
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-rose-600 hover:text-rose-700"
                                onClick={() => setRemoveTarget(sb.student)}
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                                Remove
                              </Button>
                            </TableCell>
                          ) : null}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            ) : null}
          </div>
        ) : null}

        <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Assign Students to {batch?.name}</DialogTitle>
              <DialogDescription>
                Select active students to enroll in this batch.
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3">
              {availableStudents.length === 0 ? (
                <p className="text-xs text-slate-500">
                  All active students are already enrolled in this batch.
                </p>
              ) : (
                availableStudents.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(s.id)}
                        onChange={() =>
                          setSelectedStudentIds((prev) =>
                            prev.includes(s.id)
                              ? prev.filter((x) => x !== s.id)
                              : [...prev, s.id]
                          )
                        }
                        className="h-3.5 w-3.5"
                      />
                      <span className="font-medium text-slate-900">
                        {s.fullName}
                      </span>
                    </span>
                    <span className="font-mono text-slate-500">
                      {s.studentCode}
                    </span>
                  </label>
                ))
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAssignOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={assigning || selectedStudentIds.length === 0}
                onClick={() => void handleAssignStudents()}
              >
                {assigning
                  ? "Assigning..."
                  : `Assign (${selectedStudentIds.length})`}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={removeTarget !== null}
          onOpenChange={(open) => {
            if (!open) setRemoveTarget(null);
          }}
          title="Remove Student from Batch?"
          description={`This sets ${removeTarget?.fullName} (${removeTarget?.studentCode})'s enrollment in ${batch?.name} to Dropped while preserving past attendance and billing records.`}
          confirmLabel="Remove"
          variant="destructive"
          isPending={removing}
          onConfirm={handleRemoveStudent}
        />
      </AppShell>
    </RoleGuard>
  );
}
