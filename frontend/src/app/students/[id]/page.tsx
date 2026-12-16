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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatCurrency, formatDate } from "@/lib/formatters";
import type { BatchItem, StudentProfileDetail } from "@/types/phase4";

export default function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user, token } = useAuth();
  const canEdit =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";

  const [student, setStudent] = useState<StudentProfileDetail | null>(null);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [guardianOptions, setGuardianOptions] = useState<
    Array<{ id: string; name: string; email: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load profile"
      );
    } finally {
      setLoading(false);
    }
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
      toast.success("Enrolled student in batch");
      setEnrollOpen(false);
      setBatchIdDraft("");
      setEnrollNotes("");
      await loadProfile();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to enroll batch"
      );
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
      toast.success("Enrollment status updated");
      await loadProfile();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to update"
      );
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
      toast.success("Guardian account linked");
      setGuardianOpen(false);
      await loadProfile();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to link guardian"
      );
    } finally {
      setLinkingGuardian(false);
    }
  }

  async function handleUnlinkGuardian(guardianUserId: string) {
    if (!token || !student) return;
    try {
      await apiFetch(
        `/students/${student.id}/guardians/${guardianUserId}`,
        { method: "DELETE", token }
      );
      toast.success("Guardian link removed");
      await loadProfile();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to unlink guardian"
      );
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
          <ErrorState message={error} onRetry={() => void loadProfile()} />
        ) : student ? (
          <div className="space-y-6">
            <PageHeader
              title={student.fullName}
              description={`${student.studentCode} • ${student.primaryCourse.name} • Admitted ${formatDate(student.admissionDate)}`}
              actions={
                <div className="flex gap-2">
                  <Button variant="outline" asChild>
                    <Link href="/students">
                      <ArrowLeft className="h-4 w-4" />
                      Students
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
                    <img
                      src={student.avatarUrl}
                      alt={student.fullName}
                      className="h-12 w-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : null}
                  <CardTitle>Personal & Contact Info</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status</span>
                    <StatusBadge status={student.status} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Phone</span>
                    <span className="font-medium">{student.phone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Email</span>
                    <span className="font-medium">{student.email || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Gender</span>
                    <span className="font-medium">{student.gender || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Address</span>
                    <span className="text-right font-medium">
                      {student.address || "—"}
                    </span>
                  </div>
                </CardContent>
              </Card>

              {/* Guardian Info & Portal Links */}
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Guardian Information</CardTitle>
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
                      Link Account
                    </Button>
                  ) : null}
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Name</span>
                    <span className="font-medium">{student.guardianName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Phone</span>
                    <span className="font-medium">{student.guardianPhone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Relation</span>
                    <span className="font-medium">
                      {student.guardianRelation}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                      Linked Guardian Accounts
                    </p>
                    {student.guardianLinks.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No guardian portal account linked.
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
                                title="Unlink guardian"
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
                  <CardTitle>Academic & Financial Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="rounded-lg bg-emerald-50/70 p-3">
                    <p className="text-xs font-medium text-emerald-700">
                      Attendance Rate
                    </p>
                    <p className="mt-1 text-2xl font-bold text-emerald-900">
                      {student.attendanceSummary.rate}%
                    </p>
                    <p className="text-xs text-emerald-700">
                      {student.attendanceSummary.present} present •{" "}
                      {student.attendanceSummary.late} late •{" "}
                      {student.attendanceSummary.absent} absent
                    </p>
                  </div>
                  {student.feeSummary ? (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-slate-50 p-2.5">
                        <p className="text-slate-500">Total Paid</p>
                        <p className="mt-0.5 text-base font-bold text-slate-900">
                          {formatCurrency(student.feeSummary.totalPaid)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-rose-50/60 p-2.5">
                        <p className="text-rose-600">Outstanding Due</p>
                        <p className="mt-0.5 text-base font-bold text-rose-700">
                          {formatCurrency(student.feeSummary.totalDue)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-500">
                      Financial records are restricted to institution
                      administrators, the student, and linked guardians.
                    </div>
                  )}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-slate-700">
                        Examinations ({student.examinationPlaceholder.recordedResultsCount} records)
                      </p>
                      <Link
                        href="/exams"
                        className="font-medium text-indigo-600 hover:underline"
                      >
                        View All
                      </Link>
                    </div>
                    {student.recentExamResults &&
                    student.recentExamResults.length > 0 ? (
                      <div className="mt-2 space-y-1.5">
                        {student.recentExamResults.slice(0, 3).map((er) => (
                          <div
                            key={er.id}
                            className="flex items-center justify-between rounded bg-white px-2 py-1 border border-slate-100"
                          >
                            <span className="truncate font-medium text-slate-700 pr-2">
                              {er.title}
                            </span>
                            <span className="shrink-0 font-semibold text-slate-900">
                              {er.marksObtained}/{er.totalMarks} ({er.grade}
                              {er.rank ? ` • #${er.rank}` : ""})
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-slate-500">
                        {student.examinationPlaceholder.note}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Course & Multi-Batch Enrollments */}
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>
                    Course & Batch Enrollments ({student.studentBatches.length})
                  </CardTitle>
                  <CardDescription>
                    Students can enroll in multiple batches across courses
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
                    Enroll in Batch
                  </Button>
                ) : null}
              </CardHeader>
              {student.studentBatches.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title="No batches enrolled"
                    description="Enroll this student into an active batch."
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Batch</TableHead>
                      <TableHead>Course</TableHead>
                      <TableHead>Schedule</TableHead>
                      <TableHead>Status</TableHead>
                      {canEdit ? (
                        <TableHead className="text-right">Action</TableHead>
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
                              <option value="ACTIVE">Active</option>
                              <option value="COMPLETED">Completed</option>
                              <option value="DROPPED">Dropped</option>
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
                  <CardTitle>Recent Attendance</CardTitle>
                </CardHeader>
                {student.attendanceSummary.recentRecords.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title="No attendance history"
                      description="Daily attendance logs will appear here."
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Date</TableHead>
                        <TableHead>Batch</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {student.attendanceSummary.recentRecords.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell>{formatDate(a.date)}</TableCell>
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
                    <CardTitle>Fee Records</CardTitle>
                  </CardHeader>
                  {student.feeSummary.records.length === 0 ? (
                    <CardContent>
                      <EmptyState
                        title="No fee records"
                        description="Monthly course fee bills will appear here."
                      />
                    </CardContent>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>Course / Period</TableHead>
                          <TableHead>Net Due</TableHead>
                          <TableHead>Paid</TableHead>
                          <TableHead>Status</TableHead>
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
                              {formatCurrency(f.amountDue - f.discountAmount)}
                            </TableCell>
                            <TableCell>{formatCurrency(f.amountPaid)}</TableCell>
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
              <DialogTitle>Enroll Student in Batch</DialogTitle>
              <DialogDescription>
                Assign {student?.fullName} to an additional or new batch.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Select Batch *
                </label>
                <select
                  value={batchIdDraft}
                  onChange={(e) => setBatchIdDraft(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.course.name}) — {b._count.studentBatches}/
                      {b.maxCapacity}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Notes
                </label>
                <Input
                  value={enrollNotes}
                  onChange={(e) => setEnrollNotes(e.target.value)}
                  placeholder="Optional enrollment note"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEnrollOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={enrolling || !batchIdDraft}
                onClick={() => void handleEnrollBatch()}
              >
                {enrolling ? "Enrolling..." : "Confirm Enrollment"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Link Guardian Dialog */}
        <Dialog open={guardianOpen} onOpenChange={setGuardianOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Link Guardian Portal Account</DialogTitle>
              <DialogDescription>
                Grant a Guardian user account visibility to {student?.fullName}
                &apos;s attendance, fees, and results.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Guardian Account *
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
                  Relationship *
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
                Cancel
              </Button>
              <Button
                disabled={linkingGuardian || !guardianIdDraft}
                onClick={() => void handleLinkGuardian()}
              >
                {linkingGuardian ? "Linking..." : "Link Guardian"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
