"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CalendarCheck,
  CheckCheck,
  Clock,
  Save,
  UserCheck,
  UserX,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  EmptyState,
  ErrorState,
  TableSkeleton,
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
import type { AttendanceSheetData, BatchItem, StudentItem } from "@/types/phase4";

type AttendanceMark = "PRESENT" | "ABSENT" | "LATE";

interface HistoryItem {
  id: string;
  date: string;
  status: AttendanceMark;
  remarks: string | null;
  student: { id: string; studentCode: string; fullName: string };
  batch: { id: string; code: string; name: string };
  markedBy: { id: string; name: string } | null;
}

interface AttendanceReportData {
  overall: {
    totalRecords: number;
    present: number;
    absent: number;
    late: number;
    rate: number;
  };
  students: Array<{
    studentId: string;
    studentCode: string;
    fullName: string;
    present: number;
    absent: number;
    late: number;
    total: number;
    rate: number;
  }>;
}

export default function AttendancePage() {
  const { user, token } = useAuth();
  const { t, fmtDate, fmtNumber, fmtPercent, statusLabel, apiErrorMessage } =
    useLanguage();
  const canMark =
    user?.role === "CENTER_OWNER" ||
    user?.role === "ADMIN_STAFF" ||
    user?.role === "TEACHER";

  const [tab, setTab] = useState<"mark" | "history" | "report">(
    canMark ? "mark" : "history"
  );

  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [selectedDate, setSelectedDate] = useState("2026-12-15");

  const [sheet, setSheet] = useState<AttendanceSheetData | null>(null);
  const [marksMap, setMarksMap] = useState<
    Record<string, { status: AttendanceMark; remarks: string }>
  >({});
  const [sheetLoading, setSheetLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [studentOptions, setStudentOptions] = useState<
    Array<{ id: string; fullName: string; studentCode: string }>
  >([]);
  const [historyBatchFilter, setHistoryBatchFilter] = useState("ALL");
  const [historyStudentFilter, setHistoryStudentFilter] = useState("ALL");
  const [historyStatusFilter, setHistoryStatusFilter] = useState("ALL");
  const [historyFrom, setHistoryFrom] = useState("");
  const [historyTo, setHistoryTo] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);

  const [report, setReport] = useState<AttendanceReportData | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState<{
    err: unknown;
    kind: "sheet" | "history" | "report";
  } | null>(null);

  useEffect(() => {
    setTab(canMark ? "mark" : "history");
  }, [canMark]);

  const loadBatches = useCallback(async () => {
    if (
      !token ||
      !user ||
      !["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT"].includes(
        user.role
      )
    )
      return;
    try {
      const res = await apiFetch<BatchItem[]>("/batches?limit=100", { token });
      setBatches(res.data);
      if (res.data.length > 0 && !selectedBatchId) {
        setSelectedBatchId(res.data[0]!.id);
      }
    } catch {
      // Handled gracefully if restricted
    }
  }, [token, user, selectedBatchId]);

  const loadStudentOptions = useCallback(async () => {
    if (!token || !user) return;
    if (user.role === "GUARDIAN") {
      setStudentOptions(
        (user.linkedStudents ?? []).map((s) => ({
          id: s.id,
          fullName: s.fullName,
          studentCode: s.studentCode,
        }))
      );
      return;
    }
    if (!["CENTER_OWNER", "ADMIN_STAFF", "TEACHER"].includes(user.role))
      return;
    try {
      const res = await apiFetch<StudentItem[]>("/students?limit=200", {
        token,
      });
      setStudentOptions(
        res.data.map((s) => ({
          id: s.id,
          fullName: s.fullName,
          studentCode: s.studentCode,
        }))
      );
    } catch {
      // Handled gracefully
    }
  }, [token, user]);

  useEffect(() => {
    void loadBatches();
    void loadStudentOptions();
  }, [loadBatches, loadStudentOptions]);

  const loadSheet = useCallback(async () => {
    if (!token || !canMark || !selectedBatchId || !selectedDate) return;
    setSheetLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AttendanceSheetData>(
        `/attendance/sheet?batchId=${selectedBatchId}&date=${selectedDate}`,
        { token }
      );
      setSheet(res.data);
      const nextMarks: Record<
        string,
        { status: AttendanceMark; remarks: string }
      > = {};
      for (const r of res.data.rows) {
        nextMarks[r.studentId] = {
          status: r.status ?? "PRESENT",
          remarks: r.remarks ?? "",
        };
      }
      setMarksMap(nextMarks);
    } catch (err) {
      setError({ err, kind: "sheet" });
    } finally {
      setSheetLoading(false);
    }
  }, [token, canMark, selectedBatchId, selectedDate]);

  useEffect(() => {
    if (tab === "mark") {
      void loadSheet();
    }
  }, [tab, loadSheet]);

  const loadHistory = useCallback(async () => {
    if (
      !token ||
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
    setHistoryLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (historyBatchFilter !== "ALL") params.set("batchId", historyBatchFilter);
      if (historyStudentFilter !== "ALL")
        params.set("studentId", historyStudentFilter);
      if (historyStatusFilter !== "ALL")
        params.set("status", historyStatusFilter);
      if (historyFrom) params.set("from", historyFrom);
      if (historyTo) params.set("to", historyTo);
      const res = await apiFetch<HistoryItem[]>(
        `/attendance?${params.toString()}`,
        { token }
      );
      setHistory(res.data);
    } catch (err) {
      setError({ err, kind: "history" });
    } finally {
      setHistoryLoading(false);
    }
  }, [
    token,
    user,
    historyBatchFilter,
    historyStudentFilter,
    historyStatusFilter,
    historyFrom,
    historyTo,
  ]);

  const loadReport = useCallback(async () => {
    if (
      !token ||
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
    setReportLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (historyBatchFilter !== "ALL") params.set("batchId", historyBatchFilter);
      if (historyStudentFilter !== "ALL")
        params.set("studentId", historyStudentFilter);
      if (historyFrom) params.set("from", historyFrom);
      if (historyTo) params.set("to", historyTo);
      const res = await apiFetch<AttendanceReportData>(
        `/attendance/report?${params.toString()}`,
        { token }
      );
      setReport(res.data);
    } catch (err) {
      setError({ err, kind: "report" });
    } finally {
      setReportLoading(false);
    }
  }, [token, user, historyBatchFilter, historyStudentFilter, historyFrom, historyTo]);

  useEffect(() => {
    if (tab === "history") void loadHistory();
    if (tab === "report") void loadReport();
  }, [tab, loadHistory, loadReport]);

  function markAllPresent() {
    setMarksMap((prev) => {
      const next = { ...prev };
      for (const sid of Object.keys(next)) {
        next[sid] = { ...next[sid]!, status: "PRESENT" };
      }
      return next;
    });
  }

  async function handleSaveSheet() {
    if (!token || !sheet || sheet.rows.length === 0) return;
    setSaving(true);
    try {
      const records = sheet.rows.map((r) => ({
        studentId: r.studentId,
        status: marksMap[r.studentId]?.status ?? "PRESENT",
        remarks: marksMap[r.studentId]?.remarks?.trim() || null,
      }));
      await apiFetch("/attendance/bulk", {
        method: "POST",
        token,
        body: JSON.stringify({
          batchId: sheet.batch.id,
          date: selectedDate,
          mode: "upsert",
          records,
        }),
      });
      toast.success(
        t.attendance.savedToast(
          fmtNumber(records.length),
          sheet.batch.name,
          fmtDate(selectedDate)
        )
      );
      await loadSheet();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.attendance.saveFailed));
    } finally {
      setSaving(false);
    }
  }

  const sheetStats = Object.values(marksMap).reduce(
    (acc, item) => {
      if (item.status === "PRESENT") acc.present += 1;
      else if (item.status === "ABSENT") acc.absent += 1;
      else acc.late += 1;
      return acc;
    },
    { present: 0, absent: 0, late: 0 }
  );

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
        <div className="space-y-6">
          <PageHeader
            title={t.attendance.pageTitle}
            description={t.attendance.pageDesc}
            actions={
              <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                {canMark ? (
                  <button
                    type="button"
                    onClick={() => setTab("mark")}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      tab === "mark"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.attendance.tabMark}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setTab("history")}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    tab === "history"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {t.attendance.tabHistory}
                </button>
                <button
                  type="button"
                  onClick={() => setTab("report")}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    tab === "report"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {t.attendance.tabReports}
                </button>
              </div>
            }
          />

          {error ? (
            <ErrorState
              message={apiErrorMessage(
                error.err,
                error.kind === "sheet"
                  ? t.attendance.loadSheetFailed
                  : error.kind === "history"
                    ? t.attendance.loadHistoryFailed
                    : t.attendance.loadReportFailed
              )}
              onRetry={() => {
                if (tab === "mark") void loadSheet();
                else if (tab === "history") void loadHistory();
                else void loadReport();
              }}
            />
          ) : null}

          {tab === "mark" && canMark ? (
            <div className="space-y-6">
              <Card>
                <CardContent className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="grid gap-3 sm:grid-cols-2 flex-1 max-w-xl">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          {t.attendance.batch}
                        </label>
                        <select
                          value={selectedBatchId}
                          onChange={(e) => setSelectedBatchId(e.target.value)}
                          className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                        >
                          {batches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.code})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          {t.attendance.date}
                        </label>
                        <div className="flex gap-2">
                          <Input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setSelectedDate(
                                new Date().toISOString().slice(0, 10)
                              )
                            }
                          >
                            {t.attendance.today}
                          </Button>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={markAllPresent}
                        disabled={!sheet || sheet.rows.length === 0}
                      >
                        <CheckCheck className="h-4 w-4" />
                        {t.attendance.markAllPresent}
                      </Button>
                      <Button
                        type="button"
                        disabled={saving || !sheet || sheet.rows.length === 0}
                        onClick={() => void handleSaveSheet()}
                      >
                        <Save className="h-4 w-4" />
                        {saving
                          ? t.common.saving
                          : t.attendance.saveAttendance}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-4 sm:grid-cols-4">
                <StatCard
                  title={t.attendance.enrolled}
                  value={fmtNumber(sheet?.rows.length ?? 0)}
                  icon={CalendarCheck}
                  tone="indigo"
                />
                <StatCard
                  title={t.attendance.present}
                  value={fmtNumber(sheetStats.present)}
                  icon={UserCheck}
                  tone="emerald"
                />
                <StatCard
                  title={t.attendance.late}
                  value={fmtNumber(sheetStats.late)}
                  icon={Clock}
                  tone="amber"
                />
                <StatCard
                  title={t.attendance.absent}
                  value={fmtNumber(sheetStats.absent)}
                  icon={UserX}
                  tone="rose"
                />
              </div>

              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    <span>
                      {sheet
                        ? t.attendance.rollCallTitle(
                            sheet.batch.name,
                            sheet.batch.code
                          )
                        : t.attendance.tabMark}
                    </span>
                    <Badge variant="outline">{fmtDate(selectedDate)}</Badge>
                  </CardTitle>
                  <CardDescription>
                    {sheet && sheet.summary.markedCount > 0
                      ? t.attendance.rollCallAlreadyMarked
                      : t.attendance.rollCallNewSession}
                  </CardDescription>
                </CardHeader>
                {sheetLoading ? (
                  <TableSkeleton />
                ) : !sheet || sheet.rows.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title={t.attendance.noStudentsTitle}
                      description={t.attendance.noStudentsDesc}
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{t.attendance.colStudent}</TableHead>
                        <TableHead>{t.attendance.colMarkStatus}</TableHead>
                        <TableHead>{t.attendance.colRemarks}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sheet.rows.map((r) => {
                        const current = marksMap[r.studentId]?.status ?? "PRESENT";
                        return (
                          <TableRow key={r.studentId}>
                            <TableCell>
                              <p className="font-medium text-slate-900">
                                {r.fullName}
                              </p>
                              <p className="font-mono text-xs text-slate-500">
                                {r.studentCode}
                              </p>
                            </TableCell>
                            <TableCell>
                              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 gap-1">
                                {(
                                  [
                                    {
                                      val: "PRESENT",
                                      label: t.attendance.present,
                                      active: "bg-emerald-600 text-white",
                                    },
                                    {
                                      val: "LATE",
                                      label: t.attendance.late,
                                      active: "bg-amber-500 text-white",
                                    },
                                    {
                                      val: "ABSENT",
                                      label: t.attendance.absent,
                                      active: "bg-rose-600 text-white",
                                    },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.val}
                                    type="button"
                                    onClick={() =>
                                      setMarksMap((prev) => ({
                                        ...prev,
                                        [r.studentId]: {
                                          remarks:
                                            prev[r.studentId]?.remarks ?? "",
                                          status: opt.val,
                                        },
                                      }))
                                    }
                                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                      current === opt.val
                                        ? opt.active
                                        : "text-slate-600 hover:bg-white"
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Input
                                value={marksMap[r.studentId]?.remarks ?? ""}
                                onChange={(e) =>
                                  setMarksMap((prev) => ({
                                    ...prev,
                                    [r.studentId]: {
                                      status:
                                        prev[r.studentId]?.status ?? "PRESENT",
                                      remarks: e.target.value,
                                    },
                                  }))
                                }
                                placeholder={t.attendance.optionalNote}
                                className="h-8 max-w-xs text-xs"
                              />
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          ) : null}

          {tab === "history" ? (
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>{t.attendance.historyTitle}</CardTitle>
                  <CardDescription>{t.attendance.historyDesc}</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  {batches.length > 0 ? (
                    <select
                      value={historyBatchFilter}
                      onChange={(e) => setHistoryBatchFilter(e.target.value)}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                    >
                      <option value="ALL">{t.common.allBatches}</option>
                      {batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                  {studentOptions.length > 0 ? (
                    <select
                      value={historyStudentFilter}
                      onChange={(e) => setHistoryStudentFilter(e.target.value)}
                      className="h-9 max-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                    >
                      <option value="ALL">{t.common.allStudents}</option>
                      {studentOptions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.studentCode})
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <select
                    value={historyStatusFilter}
                    onChange={(e) => setHistoryStatusFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allStatuses}</option>
                    <option value="PRESENT">{statusLabel("PRESENT")}</option>
                    <option value="LATE">{statusLabel("LATE")}</option>
                    <option value="ABSENT">{statusLabel("ABSENT")}</option>
                  </select>
                  <Input
                    type="date"
                    value={historyFrom}
                    onChange={(e) => setHistoryFrom(e.target.value)}
                    className="w-36 text-xs"
                  />
                  <Input
                    type="date"
                    value={historyTo}
                    onChange={(e) => setHistoryTo(e.target.value)}
                    className="w-36 text-xs"
                  />
                </div>
              </CardHeader>
              {historyLoading ? (
                <TableSkeleton />
              ) : history.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title={t.attendance.noHistoryTitle}
                    description={t.attendance.noHistoryDesc}
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{t.attendance.colDate}</TableHead>
                      <TableHead>{t.attendance.colStudent}</TableHead>
                      <TableHead>{t.attendance.colBatch}</TableHead>
                      <TableHead>{t.common.status}</TableHead>
                      <TableHead>{t.attendance.colMarkedBy}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((h) => (
                      <TableRow key={h.id}>
                        <TableCell>{fmtDate(h.date)}</TableCell>
                        <TableCell>
                          <p className="font-medium text-slate-900">
                            {h.student.fullName}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {h.student.studentCode}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{h.batch.code}</Badge>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={h.status} />
                        </TableCell>
                        <TableCell className="text-xs text-slate-500">
                          {h.markedBy?.name || "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          ) : null}

          {tab === "report" ? (
            <div className="space-y-6">
              {!reportLoading && report ? (
                <div className="grid gap-4 sm:grid-cols-4">
                  <StatCard
                    title={
                      user?.role === "GUARDIAN" && historyStudentFilter === "ALL"
                        ? t.attendance.combinedAttendanceRate
                        : t.attendance.attendanceRate
                    }
                    value={fmtPercent(report.overall.rate)}
                    subtitle={t.attendance.totalRecordsLabel(
                      fmtNumber(report.overall.totalRecords)
                    )}
                    icon={CalendarCheck}
                    tone="indigo"
                  />
                  <StatCard
                    title={t.attendance.present}
                    value={fmtNumber(report.overall.present)}
                    icon={UserCheck}
                    tone="emerald"
                  />
                  <StatCard
                    title={t.attendance.late}
                    value={fmtNumber(report.overall.late)}
                    icon={Clock}
                    tone="amber"
                  />
                  <StatCard
                    title={t.attendance.absent}
                    value={fmtNumber(report.overall.absent)}
                    icon={UserX}
                    tone="rose"
                  />
                </div>
              ) : null}

              <Card className="overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>{t.attendance.studentReportTitle}</CardTitle>
                    <CardDescription>
                      {t.attendance.studentReportDesc}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {batches.length > 0 ? (
                      <select
                        value={historyBatchFilter}
                        onChange={(e) => setHistoryBatchFilter(e.target.value)}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      >
                        <option value="ALL">{t.common.allBatches}</option>
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {studentOptions.length > 0 ? (
                      <select
                        value={historyStudentFilter}
                        onChange={(e) =>
                          setHistoryStudentFilter(e.target.value)
                        }
                        className="h-9 max-w-[200px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      >
                        <option value="ALL">{t.common.allStudents}</option>
                        {studentOptions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} ({s.studentCode})
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                </CardHeader>
                {reportLoading ? (
                  <TableSkeleton />
                ) : !report || report.students.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title={t.attendance.noReportTitle}
                      description={t.attendance.noReportDesc}
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{t.attendance.colStudent}</TableHead>
                        <TableHead>{t.attendance.present}</TableHead>
                        <TableHead>{t.attendance.late}</TableHead>
                        <TableHead>{t.attendance.absent}</TableHead>
                        <TableHead>{t.attendance.colSessions}</TableHead>
                        <TableHead>{t.attendance.colRate}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.students.map((s) => (
                        <TableRow key={s.studentId}>
                          <TableCell>
                            <p className="font-medium text-slate-900">
                              {s.fullName}
                            </p>
                            <p className="font-mono text-xs text-slate-500">
                              {s.studentCode}
                            </p>
                          </TableCell>
                          <TableCell className="text-emerald-700 font-medium">
                            {fmtNumber(s.present)}
                          </TableCell>
                          <TableCell className="text-amber-700 font-medium">
                            {fmtNumber(s.late)}
                          </TableCell>
                          <TableCell className="text-rose-700 font-medium">
                            {fmtNumber(s.absent)}
                          </TableCell>
                          <TableCell>{fmtNumber(s.total)}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                s.rate >= 80
                                  ? "success"
                                  : s.rate >= 60
                                    ? "warning"
                                    : "destructive"
                              }
                            >
                              {fmtPercent(s.rate)}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          ) : null}
        </div>
      </AppShell>
    </RoleGuard>
  );
}
