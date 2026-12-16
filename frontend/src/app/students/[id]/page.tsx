"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Link2, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { PageHeader } from "@/components/shared/page-header";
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
import type { BatchItem, StudentProfileDetail } from "@/types/phase4";

export default function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user, token } = useAuth();
  const {
    t,
    fmtCurrency,
    fmtDate,
    fmtNumber,
    fmtPercent,
    genderLabel,
    statusLabel,
    apiErrorMessage,
  } = useLanguage();
  const canEdit =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";

  const [student, setStudent] = useState<StudentProfileDetail | null>(null);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [guardianOptions, setGuardianOptions] = useState<
    Array<{ id: string; name: string; email: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [batchIdDraft, setBatchIdDraft] = useState("");
  const [enrollNotes, setEnrollNotes] = useState("");
  const [enrolling, setEnrolling] = useState(false);

  const [guardianOpen, setGuardianOpen] = useState(false);
  const [guardianIdDraft, setGuardianIdDraft] = useState("");
  const [relationshipDraft, setRelationshipDraft] = useState("Father");
  const [linkingGuardian, setLinkingGuardian] = useState(false);

  const loadProfile = useCallback(async () => {
    if (
      !token ||
      !id ||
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
      const [sRes, bRes, gRes] = await Promise.all([
        apiFetch<StudentProfileDetail>(`/students/${id}`, { token }),
        canEdit
          ? apiFetch<BatchItem[]>("/batches?limit=100", { token })
          : Promise.resolve({ data: [] as BatchItem[] }),
        canEdit
          ? apiFetch<Array<{ id: string; name: string; email: string }>>(
              "/students/guardians/options",
              { token }
            )
          : Promise.resolve({
              data: [] as Array<{ id: string; name: string; email: string }>,
            }),
      ]);
      setStudent(sRes.data);
      setBatches(bRes.data);
      setGuardianOptions(gRes.data);
    } catch (err) {
      setError({ err });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, id, canEdit]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function handleEnrollBatch() {
    if (!token || !student || !batchIdDraft) return;
    setEnrolling(true);
    try {
      await apiFetch(`/students/${student.id}/batches`, {
        method: "POST",
        token,
        body: JSON.stringify({
          batchId: batchIdDraft,
          notes: enrollNotes.trim() || null,
        }),
      });
      toast.success(t.students.enrolledToast);
      setEnrollOpen(false);
      setBatchIdDraft("");
      setEnrollNotes("");
      await loadProfile();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.students.enrollFailed));
    } finally {
      setEnrolling(false);
    }
  }

  async function handleUpdateEnrollment(
    batchId: string,
    status: "ACTIVE" | "COMPLETED" | "DROPPED"
  ) {
    if (!token || !student) return;
    try {
      await apiFetch(`/students/${student.id}/batches/${batchId}`, {
        method: "PATCH",
        token,
        body: JSON.stringify({ status }),
      });
      toast.success(t.students.enrollmentUpdatedToast);
      await loadProfile();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.students.enrollmentUpdateFailed));
    }
  }

  async function handleLinkGuardian() {
    if (!token || !student || !guardianIdDraft) return;
    setLinkingGuardian(true);
    try {
      await apiFetch(`/students/${student.id}/guardians`, {
        method: "POST",
        token,
        body: JSON.stringify({
          guardianUserId: guardianIdDraft,
          relationship: relationshipDraft,
          isPrimary: true,
        }),
      });
      toast.success(t.students.guardianLinkedToast);
      setGuardianOpen(false);
      await loadProfile();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.students.guardianLinkFailed));
    } finally {
      setLinkingGuardian(false);
    }
  }

  async function handleUnlinkGuardian(guardianUserId: string) {
    if (!token || !student) return;
    try {
      await apiFetch(`/students/${student.id}/guardians/${guardianUserId}`, {
        method: "DELETE",
        token,
      });
      toast.success(t.students.guardianUnlinkedToast);
      await loadProfile();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.students.guardianUnlinkFailed));
    }
  }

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
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorState
            message={apiErrorMessage(error.err, t.students.loadProfileFailed)}
            onRetry={() => void loadProfile()}
          />
        ) : student ? (
          <div className="space-y-6">
            <PageHeader
              title={student.fullName}
              description={`${student.studentCode} • ${student.primaryCourse.name} • ${t.students.colAdmitted}: ${fmtDate(student.admissionDate)}`}
              actions={
                <div className="flex gap-2">
                  <Button variant="outline" asChild>
                    <Link href="/students">
                      <ArrowLeft className="h-4 w-4" />
                      {t.students.allStudents}
                    </Link>
                  </Button>
                </div>
              }
            />

            <div className="grid gap-6 lg:grid-cols-3">
              {/* Personal & Contact Info */}
              <Card>
                <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                  {student.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={student.avatarUrl}
                      alt={student.fullName}
                      className="h-12 w-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : null}
                  <CardTitle>{t.students.personalInfoTitle}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.common.status}</span>
                    <StatusBadge status={student.status} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.teachers.phone}</span>
                    <span className="font-medium">{student.phone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.students.email}</span>
                    <span className="font-medium">{student.email || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.students.gender}</span>
                    <span className="font-medium">
                      {student.gender ? genderLabel(student.gender) : "—"}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.students.address}</span>
                    <span className="text-right font-medium">
                      {student.address || "—"}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Guardian Info & Portal Links */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle>{t.students.guardianInfoTitle}</CardTitle>
                  {canEdit && guardianOptions.length > 0 ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setGuardianIdDraft(guardianOptions[0]?.id ?? "");
                        setGuardianOpen(true);
                      }}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      {t.students.linkAccountBtn}
                    </Button>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t.students.nameLabel}
                    </span>
                    <span className="font-medium">{student.guardianName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.teachers.phone}</span>
                    <span className="font-medium">{student.guardianPhone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t.students.relationLabel}
                    </span>
                    <span className="font-medium">
                      {student.guardianRelation}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                      {t.students.linkedAccountsLabel}
                    </p>
                    {student.guardianLinks.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        {t.dashboard.noLinkedStudentsTitle}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {student.guardianLinks.map((gl) => (
                          <div
                            key={gl.id}
                            className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                          >
                            <div>
                              <p className="font-medium text-slate-800">
                                {gl.guardianUser.name} ({gl.relationship})
                              </p>
                              <p className="text-slate-500">
                                {gl.guardianUser.email}
                              </p>
                            </div>
                            {canEdit ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleUnlinkGuardian(gl.guardianUser.id)
                                }
                                className="text-rose-600 hover:text-rose-700 cursor-pointer"
                                title={t.students.unlink}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Attendance & Fee Overview */}
              <Card>
                <CardHeader>
                  <CardTitle>{t.students.academicFinancialTitle}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="rounded-lg bg-emerald-50/70 p-3">
                    <p className="text-xs font-medium text-emerald-700">
                      {t.students.attendanceRateLabel(
                        fmtNumber(student.attendanceSummary.present),
                        fmtNumber(student.attendanceSummary.late),
                        fmtNumber(student.attendanceSummary.absent),
                        fmtNumber(student.attendanceSummary.total)
                      )}
                    </p>
                    <p className="mt-1 text-xl font-bold text-emerald-900">
                      {fmtPercent(student.attendanceSummary.rate)}
                    </p>
                  </div>

                  {student.feeSummary ? (
                    <div className="rounded-lg bg-indigo-50/70 p-3">
                      <p className="text-xs font-medium text-indigo-700">
                        {t.students.feePaymentsLabel}
                      </p>
                      <p className="mt-1 text-xl font-bold text-indigo-900">
                        {t.students.paidOfBilled(
                          fmtCurrency(student.feeSummary.totalPaid),
                          fmtCurrency(student.feeSummary.totalBilled)
                        )}
                      </p>
                      <p className="text-xs text-rose-600 font-medium mt-0.5">
                        {t.students.pendingDueLabel(
                          fmtCurrency(student.feeSummary.totalDue)
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500">
                      {t.students.financialRestrictedNote}
                    </div>
                  )}

                  <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-slate-700">
                        {t.students.examinationsCount(
                          fmtNumber(
                            student.examinationPlaceholder.recordedResultsCount
                          )
                        )}
                      </p>
                      <Link
                        href="/exams"
                        className="text-[11px] font-medium text-indigo-600 hover:underline"
                      >
                        {t.students.viewResultsMerit}
                      </Link>
                    </div>
                    {student.recentExamResults &&
                    student.recentExamResults.length > 0 ? (
                      <div className="space-y-1.5">
                        {student.recentExamResults.slice(0, 3).map((er) => (
                          <div
                            key={er.id}
                            className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 text-xs border border-slate-100"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-800">
                                {er.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {er.subject}
                                {er.rank
                                  ? t.students.rankPrefix(fmtNumber(er.rank))
                                  : ""}
                              </p>
                            </div>
                            <span className="shrink-0 font-semibold text-slate-900">
                              {fmtNumber(er.marksObtained)}/
                              {fmtNumber(er.totalMarks)} ({er.grade})
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {t.students.noPublishedExamResults}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Course & Multi-Batch Enrollments */}
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {t.students.enrollmentsTitle(
                      fmtNumber(student.studentBatches.length)
                    )}
                  </CardTitle>
                  <CardDescription>
                    {t.students.noEnrollmentsDesc}
                  </CardDescription>
                </div>
                {canEdit ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setBatchIdDraft(batches[0]?.id ?? "");
                      setEnrollOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t.students.enrollInBatch}
                  </Button>
                ) : null}
              </CardHeader>
              {student.studentBatches.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title={t.students.noEnrollmentsTitle}
                    description={t.students.noEnrollmentsDesc}
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{t.students.colBatch}</TableHead>
                      <TableHead>{t.students.colCourse}</TableHead>
                      <TableHead>{t.students.colSchedule}</TableHead>
                      <TableHead>{t.common.status}</TableHead>
                      {canEdit ? (
                        <TableHead className="text-right">
                          {t.common.actions}
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {student.studentBatches.map((sb) => (
                      <TableRow key={sb.id}>
                        <TableCell>
                          <Link
                            href={`/batches/${sb.batch.id}`}
                            className="font-medium text-indigo-600 hover:underline"
                          >
                            {sb.batch.name}
                          </Link>
                          <p className="font-mono text-xs text-slate-500">
                            {sb.batch.code}
                          </p>
                        </TableCell>
                        <TableCell>{sb.batch.course.name}</TableCell>
                        <TableCell className="text-xs">
                          {sb.batch.scheduleDays} ({sb.batch.startTime}–
                          {sb.batch.endTime})
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={sb.status} />
                        </TableCell>
                        {canEdit ? (
                          <TableCell className="text-right">
                            <select
                              value={sb.status}
                              onChange={(e) =>
                                void handleUpdateEnrollment(
                                  sb.batch.id,
                                  e.target.value as
                                    | "ACTIVE"
                                    | "COMPLETED"
                                    | "DROPPED"
                                )
                              }
                              className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs"
                            >
                              <option value="ACTIVE">
                                {statusLabel("ACTIVE")}
                              </option>
                              <option value="COMPLETED">
                                {statusLabel("COMPLETED")}
                              </option>
                              <option value="DROPPED">
                                {statusLabel("DROPPED")}
                              </option>
                            </select>
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>

            {/* Recent Attendance & Fee Records */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>{t.students.recentAttendanceTitle}</CardTitle>
                </CardHeader>
                {student.attendanceSummary.recentRecords.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title={t.students.noAttendanceTitle}
                      description={t.students.noAttendanceDesc}
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{t.attendance.colDate}</TableHead>
                        <TableHead>{t.students.colBatch}</TableHead>
                        <TableHead>{t.common.status}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {student.attendanceSummary.recentRecords.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell>{fmtDate(a.date)}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{a.batch.code}</Badge>
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={a.status} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>

              {student.feeSummary ? (
                <Card className="overflow-hidden">
                  <CardHeader>
                    <CardTitle>{t.students.feeRecordsTitle}</CardTitle>
                  </CardHeader>
                  {student.feeSummary.records.length === 0 ? (
                    <CardContent>
                      <EmptyState
                        title={t.students.noFeeTitle}
                        description={t.students.noFeeDesc}
                      />
                    </CardContent>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>{t.dashboard.coursePeriod}</TableHead>
                          <TableHead>{t.students.colBilled}</TableHead>
                          <TableHead>{t.students.colPaid}</TableHead>
                          <TableHead>{t.common.status}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {student.feeSummary.records.map((f) => (
                          <TableRow key={f.id}>
                            <TableCell>
                              <p className="font-medium text-slate-900">
                                {f.course.name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {f.billingMonth}/{f.billingYear}
                              </p>
                            </TableCell>
                            <TableCell>
                              {fmtCurrency(f.amountDue - f.discountAmount)}
                            </TableCell>
                            <TableCell>{fmtCurrency(f.amountPaid)}</TableCell>
                            <TableCell>
                              <StatusBadge status={f.status} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </Card>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Enroll Batch Dialog */}
        <Dialog open={enrollOpen} onOpenChange={setEnrollOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.students.enrollModalTitle}</DialogTitle>
              <DialogDescription>{t.students.enrollModalDesc}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.students.selectBatchLabel} *
                </label>
                <select
                  value={batchIdDraft}
                  onChange={(e) => setBatchIdDraft(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.course.name}) —{" "}
                      {fmtNumber(b._count.studentBatches)}/
                      {fmtNumber(b.maxCapacity)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.students.notesOptional}
                </label>
                <Input
                  value={enrollNotes}
                  onChange={(e) => setEnrollNotes(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEnrollOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={enrolling || !batchIdDraft}
                onClick={() => void handleEnrollBatch()}
              >
                {enrolling
                  ? t.common.processing
                  : t.students.confirmEnrollment}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Link Guardian Dialog */}
        <Dialog open={guardianOpen} onOpenChange={setGuardianOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.students.linkModalTitle}</DialogTitle>
              <DialogDescription>
                {t.students.linkModalDesc(student?.fullName ?? "")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.students.guardianAccountLabel} *
                </label>
                <select
                  value={guardianIdDraft}
                  onChange={(e) => setGuardianIdDraft(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  {guardianOptions.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.email})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.students.relationshipLabel} *
                </label>
                <Input
                  value={relationshipDraft}
                  onChange={(e) => setRelationshipDraft(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setGuardianOpen(false)}
              >
                {t.common.cancel}
              </Button>
              <Button
                disabled={linkingGuardian || !guardianIdDraft}
                onClick={() => void handleLinkGuardian()}
              >
                {linkingGuardian
                  ? t.common.processing
                  : t.students.linkAccountSubmit}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
