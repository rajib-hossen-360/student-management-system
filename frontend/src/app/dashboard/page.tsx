"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  Layers,
  Megaphone,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import {
  AttendanceOverviewChart,
  RevenueOverviewChart,
} from "@/components/modules/dashboard-charts";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  formatActionLabel,
  formatCurrency,
  formatDate,
  formatDateTime,
} from "@/lib/formatters";
import { ROLE_LABELS } from "@/lib/rbac";
import type {
  AdminDashboardData,
  DashboardOverviewResponse,
  GuardianDashboardData,
  StudentDashboardData,
  StudentPortalSummary,
  TeacherDashboardData,
} from "@/types";

function AdminDashboardView({ data }: { data: AdminDashboardData }) {
  const { kpis, charts, recentAdmissions, recentActivities } = data;
  const attToday = kpis.todayAttendance;
  const attSubtitle =
    attToday.total > 0
      ? `${attToday.present} present, ${attToday.late} late (${attToday.date})`
      : attToday.latestSession
        ? `No classes today • Last (${attToday.latestSession.label}): ${attToday.latestSession.rate}%`
        : "No attendance recorded yet";

  const attDisplayValue =
    attToday.total > 0
      ? `${attToday.rate}%`
      : attToday.latestSession
        ? `${attToday.latestSession.rate}%`
        : "0%";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institution Dashboard"
        description={`${data.tenant?.name || "Bright Future Coaching Center"} — real-time overview derived from PostgreSQL records.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/attendance">Mark Attendance</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/students">View Students</Link>
            </Button>
          </div>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <StatCard
          title="Total Students"
          value={kpis.totalStudents}
          subtitle={`${kpis.activeStudents} active students enrolled`}
          icon={Users}
          tone="indigo"
        />
        <StatCard
          title="Active Students"
          value={kpis.activeStudents}
          subtitle={`${kpis.totalStudents - kpis.activeStudents} inactive or graduated`}
          icon={UserCheck}
          tone="emerald"
        />
        <StatCard
          title="Total Teachers"
          value={kpis.totalTeachers}
          subtitle={`${kpis.activeTeachers} currently active faculty`}
          icon={GraduationCap}
          tone="amber"
        />
        <StatCard
          title="Total Batches"
          value={kpis.totalBatches}
          subtitle={`${kpis.activeBatches} active cohorts running`}
          icon={Layers}
          tone="slate"
        />
        <StatCard
          title="Today's Attendance"
          value={attDisplayValue}
          subtitle={attSubtitle}
          icon={CalendarCheck}
          tone="emerald"
        />
        <StatCard
          title={`Collection (${kpis.monthlyFeeCollection.monthLabel})`}
          value={formatCurrency(kpis.monthlyFeeCollection.collected)}
          subtitle={`Out of ${formatCurrency(kpis.monthlyFeeCollection.billed)} billed`}
          icon={Wallet}
          tone="indigo"
        />
        <StatCard
          title="Outstanding Due Fees"
          value={formatCurrency(kpis.outstandingDueFees.amount)}
          subtitle={`${kpis.outstandingDueFees.unpaidRecordCount} unpaid or partial records`}
          icon={AlertCircle}
          tone="rose"
        />
        <StatCard
          title="Open Admission Leads"
          value={kpis.pendingInquiriesCount}
          subtitle={`${kpis.publishedNoticesCount} published notices`}
          icon={UserPlus}
          tone="amber"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <AttendanceOverviewChart data={charts.attendanceOverview} />
        <RevenueOverviewChart data={charts.monthlyRevenueOverview} />
      </div>

      {/* Recent Admissions & Activities */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Admissions & Inquiries</CardTitle>
              <CardDescription>
                Latest prospective leads and newly enrolled students
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admissions">All Leads</Link>
            </Button>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Applicant</TableHead>
                <TableHead>Interested Course</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentAdmissions.inquiries.map((inq) => (
                <TableRow key={inq.id}>
                  <TableCell>
                    <div>
                      <p className="font-medium text-slate-900">
                        {inq.applicantName}
                      </p>
                      <p className="text-xs text-slate-500">{inq.phone}</p>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-slate-600">
                    {inq.interestedCourse?.name || "General"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{inq.source}</Badge>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={inq.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-indigo-600" />
              Recent Activities
            </CardTitle>
            <CardDescription>
              Audited institution actions and staff activity
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentActivities.length === 0 ? (
              <EmptyState
                title="No recent activity"
                description="Audited events will appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {recentActivities.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">
                        {formatActionLabel(act.action)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {act.user?.name ?? "System"}{" "}
                        {act.user?.role
                          ? `(${ROLE_LABELS[act.user.role]})`
                          : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {formatDateTime(act.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function TeacherDashboardView({ data }: { data: TeacherDashboardData }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Faculty Dashboard"
        description="Your assigned batches, weekly class routine, and examination schedule."
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Assigned Batches"
          value={data.kpis.assignedBatches}
          icon={Layers}
          tone="indigo"
        />
        <StatCard
          title="Assigned Students"
          value={data.kpis.assignedStudents}
          icon={Users}
          tone="emerald"
        />
        <StatCard
          title="Weekly Classes"
          value={data.kpis.weeklyClasses}
          icon={BookOpen}
          tone="amber"
        />
        <StatCard
          title="Upcoming Exams"
          value={data.kpis.upcomingExams}
          icon={ClipboardList}
          tone="slate"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <AttendanceOverviewChart
          data={data.charts.attendanceOverview}
          title="Assigned Batch Attendance"
          description="Attendance across the batches you teach"
        />

        <Card>
          <CardHeader>
            <CardTitle>Assigned Batches</CardTitle>
            <CardDescription>
              Batches assigned directly or via class routine
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.assignedBatches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 p-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {b.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {b.courseName} • {b.scheduleDays} ({b.startTime}–{b.endTime})
                  </p>
                </div>
                <Badge>{b.studentCount} students</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Class Routine</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Day</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Batch</TableHead>
                <TableHead>Subject</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.routine.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.dayOfWeek}</TableCell>
                  <TableCell className="text-xs">
                    {r.startTime}–{r.endTime}
                  </TableCell>
                  <TableCell>{r.batchName}</TableCell>
                  <TableCell>{r.subject}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-indigo-600" />
              Faculty & Center Notices
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.notices.map((n) => (
              <div
                key={n.id}
                className="flex items-center justify-between border-b border-slate-100 pb-2.5 last:border-0 last:pb-0"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-500">
                    {formatDate(n.publishedAt)}
                  </p>
                </div>
                <StatusBadge status={n.category} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StudentSummarySection({
  summary,
}: {
  summary: StudentPortalSummary;
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Attendance Rate"
          value={`${summary.attendanceSummary.rate}%`}
          subtitle={`${summary.attendanceSummary.present} present • ${summary.attendanceSummary.late} late • ${summary.attendanceSummary.absent} absent (${summary.attendanceSummary.total} total)`}
          icon={CalendarCheck}
          tone="emerald"
        />
        <StatCard
          title="Enrolled Batches"
          value={summary.batches.length}
          subtitle={
            summary.batches.length > 0
              ? summary.batches
                  .map((b) => `${b.name} (${b.code})`)
                  .join(", ")
              : "No active batch assigned"
          }
          icon={Layers}
          tone="indigo"
        />
        <StatCard
          title="Total Fees Paid"
          value={formatCurrency(summary.feeSummary.totalPaid)}
          subtitle={`Out of ${formatCurrency(summary.feeSummary.totalBilled)} billed`}
          icon={Wallet}
          tone="slate"
        />
        <StatCard
          title="Pending Fee Due"
          value={formatCurrency(summary.feeSummary.totalDue)}
          subtitle={`Student ID: ${summary.student.studentCode}`}
          icon={AlertCircle}
          tone={summary.feeSummary.totalDue > 0 ? "rose" : "emerald"}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Enrolled Batches</CardTitle>
          <CardDescription>
            Active batch assignments for {summary.student.fullName} (
            {summary.student.studentCode})
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary.batches.length === 0 ? (
            <EmptyState
              title="No active batches enrolled"
              description="No active batch assignments were found for this student."
            />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {summary.batches.map((b) => (
                <div
                  key={b.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {b.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {b.courseName} • {b.scheduleDays} ({b.startTime}–
                      {b.endTime})
                      {b.room ? ` • ${b.room}` : ""}
                    </p>
                  </div>
                  <Badge variant="outline" className="shrink-0 font-mono">
                    {b.code}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Published Exam Results</CardTitle>
          </CardHeader>
          {summary.examResults.length === 0 ? (
            <CardContent>
              <EmptyState
                title="No published results"
                description="Exam results will appear once published by faculty."
              />
            </CardContent>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Examination</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead>Rank</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.examResults.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <p className="font-medium text-slate-900">{r.title}</p>
                      <p className="text-xs text-slate-500">{r.subject}</p>
                    </TableCell>
                    <TableCell>
                      {r.marksObtained}/{r.totalMarks} ({r.percentage}%)
                    </TableCell>
                    <TableCell>
                      <Badge variant={r.isPassed ? "success" : "destructive"}>
                        {r.grade}
                      </Badge>
                    </TableCell>
                    <TableCell>{r.rank ? `#${r.rank}` : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>

        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Recent Fee Ledger</CardTitle>
          </CardHeader>
          {summary.feeSummary.recentRecords.length === 0 ? (
            <CardContent>
              <EmptyState
                title="No fee records"
                description="Fee billing entries will appear once generated."
              />
            </CardContent>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Course / Period</TableHead>
                  <TableHead>Due</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.feeSummary.recentRecords.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell>
                      <p className="font-medium text-slate-900">{f.courseName}</p>
                      <p className="text-xs text-slate-500">
                        {f.billingMonth}/{f.billingYear}
                      </p>
                    </TableCell>
                    <TableCell>{formatCurrency(f.amountDue)}</TableCell>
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
      </div>
    </div>
  );
}

function StudentDashboardView({ data }: { data: StudentDashboardData }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Student Portal"
        description={
          data.profile
            ? `${data.profile.student.fullName} (${data.profile.student.studentCode}) — ${data.profile.student.primaryCourseName}`
            : "Personal academic overview"
        }
      />
      {data.profile ? (
        <StudentSummarySection summary={data.profile} />
      ) : (
        <EmptyState
          title="Student profile not linked"
          description="Contact your coaching center administrator to link your student profile."
        />
      )}
      <Card>
        <CardHeader>
          <CardTitle>Published Notices</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {data.notices.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0 last:pb-0"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-500">
                  {formatDate(n.publishedAt)}
                </p>
              </div>
              <StatusBadge status={n.category} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function GuardianDashboardView({ data }: { data: GuardianDashboardData }) {
  const { token } = useAuth();
  const [viewData, setViewData] = useState<GuardianDashboardData>(data);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    data.selectedStudentId ?? data.linkedStudents[0]?.student.id ?? ""
  );
  const [switchingStudent, setSwitchingStudent] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const switchAbortRef = useRef<AbortController | null>(null);
  const switchSeqRef = useRef(0);

  useEffect(() => {
    setViewData(data);
    setSelectedStudentId((prev) => {
      if (prev && data.linkedStudents.some((ls) => ls.student.id === prev)) {
        return prev;
      }
      return data.selectedStudentId ?? data.linkedStudents[0]?.student.id ?? "";
    });
  }, [data]);

  useEffect(() => {
    return () => {
      switchAbortRef.current?.abort();
    };
  }, []);

  async function handleSelectStudent(studentId: string) {
    if (!token) return;
    if (studentId === selectedStudentId && !switchError) return;

    setSelectedStudentId(studentId);
    setSwitchError(null);
    setSwitchingStudent(true);

    switchAbortRef.current?.abort();
    const controller = new AbortController();
    switchAbortRef.current = controller;
    const seq = ++switchSeqRef.current;

    try {
      const res = await apiFetch<DashboardOverviewResponse>(
        `/dashboard/overview?studentId=${encodeURIComponent(studentId)}`,
        { token, signal: controller.signal }
      );
      if (seq !== switchSeqRef.current) return;
      if (res.data.role === "GUARDIAN") {
        setViewData(res.data);
      }
    } catch (err) {
      if (controller.signal.aborted || seq !== switchSeqRef.current) return;
      setSwitchError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load selected student summary"
      );
    } finally {
      if (seq === switchSeqRef.current) {
        setSwitchingStudent(false);
      }
    }
  }

  const candidateStudent =
    viewData.selectedStudent &&
    viewData.selectedStudent.student.id === selectedStudentId
      ? viewData.selectedStudent
      : viewData.linkedStudents.find(
          (ls) => ls.student.id === selectedStudentId
        ) ?? null;

  const currentStudent =
    !switchingStudent &&
    !switchError &&
    candidateStudent &&
    candidateStudent.student.id === selectedStudentId
      ? candidateStudent
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guardian Portal"
        description={`Combined Guardian Summary (${viewData.summary.linkedStudentsCount} linked student(s)) • Combined pending dues: ${formatCurrency(viewData.summary.combinedDueFees)}`}
      />

      {viewData.linkedStudents.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {viewData.linkedStudents.map((ls) => (
              <Button
                key={ls.student.id}
                variant={
                  ls.student.id === selectedStudentId ? "default" : "outline"
                }
                size="sm"
                disabled={switchingStudent && ls.student.id === selectedStudentId}
                onClick={() => void handleSelectStudent(ls.student.id)}
              >
                {ls.student.fullName} ({ls.student.studentCode})
              </Button>
            ))}
          </div>
          {currentStudent ? (
            <p className="text-xs text-slate-600">
              Showing selected student metrics for{" "}
              <span className="font-semibold text-slate-900">
                {currentStudent.student.fullName} (
                {currentStudent.student.studentCode})
              </span>{" "}
              • {currentStudent.student.primaryCourseName}
            </p>
          ) : null}
        </div>
      ) : null}

      {switchingStudent ? (
        <DashboardSkeleton />
      ) : switchError ? (
        <ErrorState
          message={switchError}
          onRetry={() => void handleSelectStudent(selectedStudentId)}
        />
      ) : currentStudent ? (
        <StudentSummarySection
          key={currentStudent.student.id}
          summary={currentStudent}
        />
      ) : (
        <EmptyState
          title="No linked students"
          description="No students are currently linked to this guardian account."
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>Guardian Notices</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {viewData.notices.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-0 last:pb-0"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-500">
                  {formatDate(n.publishedAt)}
                </p>
              </div>
              <StatusBadge status={n.category} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function DashboardPage() {
  const { user, token } = useAuth();
  const [data, setData] = useState<DashboardOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async () => {
    if (!token || !user || user.role === "SUPER_ADMIN") return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<DashboardOverviewResponse>(
        "/dashboard/overview",
        { token }
      );
      setData(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load dashboard overview"
      );
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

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
          <ErrorState message={error} onRetry={() => void fetchDashboard()} />
        ) : data ? (
          <>
            {(data.role === "CENTER_OWNER" || data.role === "ADMIN_STAFF") && (
              <AdminDashboardView data={data} />
            )}
            {data.role === "TEACHER" && <TeacherDashboardView data={data} />}
            {data.role === "STUDENT" && <StudentDashboardView data={data} />}
            {data.role === "GUARDIAN" && <GuardianDashboardView data={data} />}
          </>
        ) : null}
      </AppShell>
    </RoleGuard>
  );
}
