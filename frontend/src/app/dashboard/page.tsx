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
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
import type {
  AdminDashboardData,
  DashboardOverviewResponse,
  GuardianDashboardData,
  StudentDashboardData,
  StudentPortalSummary,
  TeacherDashboardData,
} from "@/types";

function AdminDashboardView({ data }: { data: AdminDashboardData }) {
  const {
    t,
    fmtCurrency,
    fmtNumber,
    fmtPercent,
    fmtDateTime,
    actionLabel,
    roleLabel,
    inquirySourceLabel,
  } = useLanguage();
  const { kpis, charts, recentAdmissions, recentActivities } = data;
  const attToday = kpis.todayAttendance;
  const attSubtitle =
    attToday.total > 0
      ? t.dashboard.todayAttSummary(
          fmtNumber(attToday.present),
          fmtNumber(attToday.late),
          attToday.date
        )
      : attToday.latestSession
        ? t.dashboard.noClassesTodayLast(
            attToday.latestSession.label,
            fmtPercent(attToday.latestSession.rate)
          )
        : t.dashboard.noAttendanceYet;

  const attDisplayValue =
    attToday.total > 0
      ? fmtPercent(attToday.rate)
      : attToday.latestSession
        ? fmtPercent(attToday.latestSession.rate)
        : fmtPercent(0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.dashboard.adminTitle}
        description={t.dashboard.adminDescription(
          data.tenant?.name || t.brand.centerName
        )}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/attendance">{t.dashboard.markAttendance}</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/students">{t.dashboard.viewStudents}</Link>
            </Button>
          </div>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <StatCard
          title={t.dashboard.totalStudents}
          value={fmtNumber(kpis.totalStudents)}
          subtitle={t.dashboard.activeStudentsSubtitle(
            fmtNumber(kpis.activeStudents)
          )}
          icon={Users}
          tone="indigo"
        />
        <StatCard
          title={t.dashboard.activeStudents}
          value={fmtNumber(kpis.activeStudents)}
          subtitle={t.dashboard.inactiveGradSubtitle(
            fmtNumber(Math.max(0, kpis.totalStudents - kpis.activeStudents))
          )}
          icon={UserCheck}
          tone="emerald"
        />
        <StatCard
          title={t.dashboard.totalTeachers}
          value={fmtNumber(kpis.totalTeachers)}
          subtitle={t.dashboard.activeFacultySubtitle(
            fmtNumber(kpis.activeTeachers)
          )}
          icon={GraduationCap}
          tone="amber"
        />
        <StatCard
          title={t.dashboard.totalBatches}
          value={fmtNumber(kpis.totalBatches)}
          subtitle={t.dashboard.activeCohortsSubtitle(
            fmtNumber(kpis.activeBatches)
          )}
          icon={Layers}
          tone="slate"
        />
        <StatCard
          title={t.dashboard.todaysAttendance}
          value={attDisplayValue}
          subtitle={attSubtitle}
          icon={CalendarCheck}
          tone="emerald"
        />
        <StatCard
          title={t.dashboard.collectionMonth(
            kpis.monthlyFeeCollection.monthLabel
          )}
          value={fmtCurrency(kpis.monthlyFeeCollection.collected)}
          subtitle={t.dashboard.outOfBilled(
            fmtCurrency(kpis.monthlyFeeCollection.billed)
          )}
          icon={Wallet}
          tone="indigo"
        />
        <StatCard
          title={t.dashboard.outstandingDues}
          value={fmtCurrency(kpis.outstandingDueFees.amount)}
          subtitle={t.dashboard.unpaidPartialRecords(
            fmtNumber(kpis.outstandingDueFees.unpaidRecordCount)
          )}
          icon={AlertCircle}
          tone="rose"
        />
        <StatCard
          title={t.dashboard.openAdmissionLeads}
          value={fmtNumber(kpis.pendingInquiriesCount)}
          subtitle={t.dashboard.publishedNoticesSubtitle(
            fmtNumber(kpis.publishedNoticesCount)
          )}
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
              <CardTitle>{t.dashboard.recentAdmissions}</CardTitle>
              <CardDescription>{t.dashboard.recentAdmissionsDesc}</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admissions">{t.dashboard.allLeads}</Link>
            </Button>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t.dashboard.applicant}</TableHead>
                <TableHead>{t.dashboard.interestedCourse}</TableHead>
                <TableHead>{t.dashboard.source}</TableHead>
                <TableHead>{t.common.status}</TableHead>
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
                    {inq.interestedCourse?.name || t.brand.generalLabel}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {inquirySourceLabel(inq.source)}
                    </Badge>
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
              {t.dashboard.recentActivities}
            </CardTitle>
            <CardDescription>{t.dashboard.recentActivitiesDesc}</CardDescription>
          </CardHeader>
          <CardContent>
            {recentActivities.length === 0 ? (
              <EmptyState
                title={t.dashboard.noRecentActivity}
                description={t.dashboard.noRecentActivityDesc}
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
                        {actionLabel(act.action)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {act.user?.name ?? t.brand.systemActor}{" "}
                        {act.user?.role ? `(${roleLabel(act.user.role)})` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {fmtDateTime(act.createdAt)}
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
  const { t, fmtNumber, fmtDate, dayLabel } = useLanguage();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.dashboard.teacherTitle}
        description={t.dashboard.teacherDescription}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title={t.dashboard.assignedBatches}
          value={fmtNumber(data.kpis.assignedBatches)}
          icon={Layers}
          tone="indigo"
        />
        <StatCard
          title={t.dashboard.assignedStudents}
          value={fmtNumber(data.kpis.assignedStudents)}
          icon={Users}
          tone="emerald"
        />
        <StatCard
          title={t.dashboard.weeklyClasses}
          value={fmtNumber(data.kpis.weeklyClasses)}
          icon={BookOpen}
          tone="amber"
        />
        <StatCard
          title={t.dashboard.upcomingExams}
          value={fmtNumber(data.kpis.upcomingExams)}
          icon={ClipboardList}
          tone="slate"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <AttendanceOverviewChart
          data={data.charts.attendanceOverview}
          title={t.dashboard.assignedBatchAttendance}
          description={t.dashboard.assignedBatchAttendanceDesc}
        />

        <Card>
          <CardHeader>
            <CardTitle>{t.dashboard.assignedBatches}</CardTitle>
            <CardDescription>{t.dashboard.assignedBatchesDesc}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.assignedBatches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {b.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {b.courseName} • {b.scheduleDays} ({b.startTime}–{b.endTime})
                  </p>
                </div>
                <Badge className="shrink-0">
                  {t.dashboard.studentsCountBadge(fmtNumber(b.studentCount))}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>{t.dashboard.classRoutine}</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t.dashboard.day}</TableHead>
                <TableHead>{t.dashboard.time}</TableHead>
                <TableHead>{t.dashboard.batch}</TableHead>
                <TableHead>{t.dashboard.subject}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.routine.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    {dayLabel(r.dayOfWeek)}
                  </TableCell>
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
              {t.dashboard.facultyNotices}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.notices.map((n) => (
              <div
                key={n.id}
                className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5 last:border-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {n.title}
                  </p>
                  <p className="text-xs text-slate-500">
                    {fmtDate(n.publishedAt)}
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
  const { t, fmtCurrency, fmtNumber, fmtPercent } = useLanguage();

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title={t.dashboard.attendanceRate}
          value={fmtPercent(summary.attendanceSummary.rate)}
          subtitle={t.dashboard.attendanceBreakdown(
            fmtNumber(summary.attendanceSummary.present),
            fmtNumber(summary.attendanceSummary.late),
            fmtNumber(summary.attendanceSummary.absent),
            fmtNumber(summary.attendanceSummary.total)
          )}
          icon={CalendarCheck}
          tone="emerald"
        />
        <StatCard
          title={t.dashboard.enrolledBatches}
          value={fmtNumber(summary.batches.length)}
          subtitle={
            summary.batches.length > 0
              ? summary.batches
                  .map((b) => `${b.name} (${b.code})`)
                  .join(", ")
              : t.dashboard.noActiveBatchAssigned
          }
          icon={Layers}
          tone="indigo"
        />
        <StatCard
          title={t.dashboard.totalFeesPaid}
          value={fmtCurrency(summary.feeSummary.totalPaid)}
          subtitle={t.dashboard.outOfBilled(
            fmtCurrency(summary.feeSummary.totalBilled)
          )}
          icon={Wallet}
          tone="slate"
        />
        <StatCard
          title={t.dashboard.pendingFeeDue}
          value={fmtCurrency(summary.feeSummary.totalDue)}
          subtitle={t.dashboard.studentIdLabel(summary.student.studentCode)}
          icon={AlertCircle}
          tone={summary.feeSummary.totalDue > 0 ? "rose" : "emerald"}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.dashboard.enrolledBatches}</CardTitle>
          <CardDescription>
            {t.dashboard.activeBatchAssignmentsFor(
              summary.student.fullName,
              summary.student.studentCode
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary.batches.length === 0 ? (
            <EmptyState
              title={t.dashboard.noActiveBatchesTitle}
              description={t.dashboard.noActiveBatchesDesc}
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
            <CardTitle>{t.dashboard.publishedExamResults}</CardTitle>
          </CardHeader>
          {summary.examResults.length === 0 ? (
            <CardContent>
              <EmptyState
                title={t.dashboard.noPublishedResults}
                description={t.dashboard.noPublishedResultsDesc}
              />
            </CardContent>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t.dashboard.examination}</TableHead>
                  <TableHead>{t.dashboard.score}</TableHead>
                  <TableHead>{t.dashboard.grade}</TableHead>
                  <TableHead>{t.dashboard.rank}</TableHead>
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
            <CardTitle>{t.dashboard.recentFeeLedger}</CardTitle>
          </CardHeader>
          {summary.feeSummary.recentRecords.length === 0 ? (
            <CardContent>
              <EmptyState
                title={t.dashboard.noFeeRecords}
                description={t.dashboard.noFeeRecordsStudentDesc}
              />
            </CardContent>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>{t.dashboard.coursePeriod}</TableHead>
                  <TableHead>{t.dashboard.due}</TableHead>
                  <TableHead>{t.dashboard.paid}</TableHead>
                  <TableHead>{t.common.status}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.feeSummary.recentRecords.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell>
                      <p className="font-medium text-slate-900">
                        {f.courseName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {f.billingMonth}/{f.billingYear}
                      </p>
                    </TableCell>
                    <TableCell>{fmtCurrency(f.amountDue)}</TableCell>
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
      </div>
    </div>
  );
}

function StudentDashboardView({ data }: { data: StudentDashboardData }) {
  const { t, fmtDate } = useLanguage();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.dashboard.studentPortalTitle}
        description={
          data.profile
            ? `${data.profile.student.fullName} (${data.profile.student.studentCode}) — ${data.profile.student.primaryCourseName}`
            : t.dashboard.personalAcademicOverview
        }
      />
      {data.profile ? (
        <StudentSummarySection summary={data.profile} />
      ) : (
        <EmptyState
          title={t.dashboard.profileNotLinkedTitle}
          description={t.dashboard.profileNotLinkedDesc}
        />
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t.dashboard.publishedNotices}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {data.notices.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 last:border-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-500">
                  {fmtDate(n.publishedAt)}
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
  const { t, fmtCurrency, fmtNumber, fmtDate, apiErrorMessage } = useLanguage();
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
      setSwitchError(apiErrorMessage(err, t.dashboard.guardianSwitchError));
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
        title={t.dashboard.guardianPortalTitle}
        description={t.dashboard.combinedGuardianSummary(
          fmtNumber(viewData.summary.linkedStudentsCount),
          fmtCurrency(viewData.summary.combinedDueFees)
        )}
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
                disabled={
                  switchingStudent && ls.student.id === selectedStudentId
                }
                onClick={() => void handleSelectStudent(ls.student.id)}
              >
                {ls.student.fullName} ({ls.student.studentCode})
              </Button>
            ))}
          </div>
          {currentStudent ? (
            <p className="text-xs text-slate-600">
              {t.dashboard.showingSelectedStudentPrefix}{" "}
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
          title={t.dashboard.noLinkedStudentsTitle}
          description={t.dashboard.noLinkedStudentsDesc}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t.dashboard.guardianNotices}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {viewData.notices.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 last:border-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">{n.title}</p>
                <p className="text-xs text-slate-500">
                  {fmtDate(n.publishedAt)}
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
  const { t, apiErrorMessage } = useLanguage();
  const [data, setData] = useState<DashboardOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);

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
      setError({ err });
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
          <ErrorState
            message={apiErrorMessage(error.err, t.dashboard.loadFailed)}
            onRetry={() => void fetchDashboard()}
          />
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
