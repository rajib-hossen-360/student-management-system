"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Plus,
  Save,
  Trash2,
  UserMinus,
  UserPlus,
} from "lucide-react";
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
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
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
  const { t, fmtDate, fmtNumber, dayLabel, apiErrorMessage } = useLanguage();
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
  const [error, setError] = useState<{ err: unknown } | null>(null);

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
          ? apiFetch<StudentItem[]>("/students?limit=200&status=ACTIVE", {
              token,
            })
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
      setError({ err });
    } finally {
      setLoading(false);
    }
  }, [token, id, user, canEdit]);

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
        toast.error(t.batches.slotNeedSubject);
        return;
      }
      if (r.startTime >= r.endTime) {
        toast.error(t.batches.invalidTimeSlot(dayLabel(r.dayOfWeek)));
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
      toast.success(t.batches.routineSaved);
      await loadBatch();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.batches.routineSaveFailed));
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
      toast.success(
        t.batches.assignedStudentsToast(fmtNumber(res.data.assignedCount))
      );
      setAssignOpen(false);
      setSelectedStudentIds([]);
      await loadBatch();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.batches.assignFailed));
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
      toast.success(
        t.batches.removedStudentToast(removeTarget.fullName, batch.name)
      );
      setRemoveTarget(null);
      await loadBatch();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.batches.removeFailed));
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
          <ErrorState
            message={apiErrorMessage(error.err, t.batches.loadDetailFailed)}
            onRetry={() => void loadBatch()}
          />
        ) : batch ? (
          <div className="space-y-6">
            <PageHeader
              title={batch.name}
              description={`${batch.code} • ${batch.course.name} • ${batch.scheduleDays} (${batch.startTime}–${batch.endTime})`}
              actions={
                <Button variant="outline" asChild>
                  <Link href="/batches">
                    <ArrowLeft className="h-4 w-4" />
                    {t.batches.allBatches}
                  </Link>
                </Button>
              }
            />

            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle>{t.batches.overviewTitle}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.common.status}</span>
                    <StatusBadge status={batch.status} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t.batches.leadTeacherLabel}
                    </span>
                    <span className="font-medium">
                      {batch.teacher?.fullName || t.courses.unassigned}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t.batches.roomLabel}
                    </span>
                    <span className="font-medium">
                      {batch.room || t.common.tba}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t.batches.startDateLabel}
                    </span>
                    <span className="font-medium">
                      {fmtDate(batch.startDate)}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle>{t.batches.capacityTrackingTitle}</CardTitle>
                  <CardDescription>
                    {t.batches.activeEnrolledStudents}:{" "}
                    {t.batches.seatsUsed(
                      fmtNumber(batch._count.studentBatches),
                      fmtNumber(batch.maxCapacity)
                    )}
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
                      <strong>
                        {t.batches.remainingSeats(
                          fmtNumber(
                            Math.max(
                              0,
                              batch.maxCapacity - batch._count.studentBatches
                            )
                          )
                        )}
                      </strong>
                    </span>
                    <span>•</span>
                    <span>
                      {t.batches.scheduleLabel}:{" "}
                      <strong>{batch.scheduleDays}</strong>
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>{t.batches.classRoutineTitle}</CardTitle>
                  <CardDescription>
                    {t.batches.classRoutineDesc}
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
                      {t.batches.addSlot}
                    </Button>
                    <Button
                      size="sm"
                      disabled={savingRoutine}
                      onClick={() => void handleSaveRoutine()}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingRoutine
                        ? t.common.saving
                        : t.batches.saveRoutine}
                    </Button>
                  </div>
                ) : null}
              </CardHeader>
              <CardContent>
                {routineDraft.length === 0 ? (
                  <EmptyState
                    title={t.batches.noRoutineTitle}
                    description={t.batches.noRoutineDesc}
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
                              {dayLabel(d)}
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
                          placeholder={t.batches.subjectPlaceholder}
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
                          <option value="">{t.batches.anyTeacher}</option>
                          {teachers.map((tr) => (
                            <option key={tr.id} value={tr.id}>
                              {tr.fullName}
                            </option>
                          ))}
                        </select>
                        <div className="sm:col-span-2 flex gap-1.5">
                          <Input
                            value={row.room ?? ""}
                            onChange={(e) =>
                              updateRow(idx, { room: e.target.value })
                            }
                            placeholder={t.batches.roomPlaceholder}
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
                        <TableHead>{t.batches.colDay}</TableHead>
                        <TableHead>{t.batches.colTime}</TableHead>
                        <TableHead>{t.batches.colSubject}</TableHead>
                        <TableHead>{t.batches.colTeacher}</TableHead>
                        <TableHead>{t.batches.colRoom}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {batch.classRoutines.map((r, idx) => (
                        <TableRow key={r.id ?? idx}>
                          <TableCell className="font-medium">
                            {dayLabel(r.dayOfWeek)}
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

            {user?.role !== "STUDENT" ? (
              <Card className="overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>
                      {t.batches.enrolledRosterTitle(
                        fmtNumber(batch.studentBatches.length)
                      )}
                    </CardTitle>
                    <CardDescription>
                      {t.batches.enrolledRosterDesc}
                    </CardDescription>
                  </div>
                  {canEdit ? (
                    <Button
                      size="sm"
                      onClick={() => setAssignOpen(true)}
                      disabled={availableStudents.length === 0}
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      {t.batches.assignStudents}
                    </Button>
                  ) : null}
                </CardHeader>
                {batch.studentBatches.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title={t.batches.noRosterTitle}
                      description={t.batches.noRosterDesc}
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{t.batches.colStudent}</TableHead>
                        <TableHead>{t.common.phone}</TableHead>
                        <TableHead>{t.common.guardianPhone}</TableHead>
                        <TableHead>{t.common.status}</TableHead>
                        {canEdit ? (
                          <TableHead className="text-right">
                            {t.common.actions}
                          </TableHead>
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
                                {t.batches.remove}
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
              <DialogTitle>
                {t.batches.assignModalTitle(batch?.name ?? "")}
              </DialogTitle>
              <DialogDescription>{t.batches.assignModalDesc}</DialogDescription>
            </DialogHeader>
            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3">
              {availableStudents.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {t.batches.noEligibleStudents}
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
                {t.common.cancel}
              </Button>
              <Button
                disabled={assigning || selectedStudentIds.length === 0}
                onClick={() => void handleAssignStudents()}
              >
                {assigning
                  ? t.common.processing
                  : t.batches.enrollSelected(
                      fmtNumber(selectedStudentIds.length)
                    )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={removeTarget !== null}
          onOpenChange={(open) => {
            if (!open) setRemoveTarget(null);
          }}
          title={t.batches.removeConfirmTitle}
          description={t.batches.removeConfirmDesc(
            removeTarget?.fullName ?? "",
            batch?.name ?? ""
          )}
          confirmLabel={t.batches.removeConfirmAction}
          variant="destructive"
          isPending={removing}
          onConfirm={handleRemoveStudent}
        />
      </AppShell>
    </RoleGuard>
  );
}
