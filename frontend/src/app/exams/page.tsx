"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Archive,
  Award,
  CheckCircle2,
  ClipboardEdit,
  ClipboardList,
  Lock,
  Pencil,
  Plus,
  Printer,
  Save,
  Send,
  ShieldAlert,
  Trophy,
  Undo2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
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
import type { TranslationDictionary } from "@/i18n/types";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
import type {
  BatchItem,
  CourseItem,
  ExamItem,
  ExamMarksSheetData,
  ExamMeritListData,
  StudentExamResultItem,
} from "@/types/phase4";

function buildExamSchema(t: TranslationDictionary) {
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(3, t.common.validation.minChars(3))
        .max(160),
      examType: z.enum(["WEEKLY", "MONTHLY", "MODEL_TEST", "FINAL"]),
      subject: z
        .string()
        .trim()
        .min(2, t.common.validation.minChars(2))
        .max(100),
      courseId: z.string().min(1, t.common.validation.selectCourse),
      batchId: z.string().min(1, t.common.validation.selectBatch),
      examDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, t.common.validation.invalidDate),
      durationMinutes: z.coerce.number().int().min(10).max(600),
      totalMarks: z.coerce
        .number()
        .positive(t.common.validation.positiveAmount)
        .max(1000),
      passMarks: z.coerce.number().min(0).max(1000),
      description: z.string().trim().max(500).optional(),
    })
    .refine((v) => v.passMarks <= v.totalMarks, {
      message: t.common.validation.passCannotExceedTotal,
      path: ["passMarks"],
    });
}

type ExamFormValues = z.infer<ReturnType<typeof buildExamSchema>>;

const EXAM_TYPES = ["WEEKLY", "MONTHLY", "MODEL_TEST", "FINAL"] as const;
const EXAM_STATUSES = [
  "SCHEDULED",
  "ONGOING",
  "COMPLETED",
  "PUBLISHED",
] as const;

export default function ExamsPage() {
  const { user, token } = useAuth();
  const {
    t,
    fmtNumber,
    fmtPercent,
    fmtDate,
    statusLabel,
    examTypeLabel,
    apiErrorMessage,
  } = useLanguage();
  const isStaff =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";
  const canManageMarks = isStaff || user?.role === "TEACHER";
  const isPortalViewer =
    user?.role === "STUDENT" || user?.role === "GUARDIAN";

  const examFormSchema = useMemo(() => buildExamSchema(t), [t]);

  const [staffTab, setStaffTab] = useState<"exams" | "marks" | "merit">(
    "exams"
  );
  const [portalTab, setPortalTab] = useState<"results" | "merit">("results");

  const [exams, setExams] = useState<ExamItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [myResults, setMyResults] = useState<StudentExamResultItem[]>([]);

  const [courseFilter, setCourseFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [studentFilter, setStudentFilter] = useState("ALL");

  const [selectedExamId, setSelectedExamId] = useState("");
  const examsRef = useRef<ExamItem[]>([]);
  const [marksSheet, setMarksSheet] = useState<ExamMarksSheetData | null>(null);
  const [marksDraft, setMarksDraft] = useState<
    Record<string, { marks: string; remarks: string }>
  >({});
  const [sheetLoading, setSheetLoading] = useState(false);
  const [savingMarks, setSavingMarks] = useState(false);

  const [meritData, setMeritData] = useState<ExamMeritListData | null>(null);
  const [meritLoading, setMeritLoading] = useState(false);

  const langRef = useRef({ apiErrorMessage, t });
  langRef.current = { apiErrorMessage, t };

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);

  // Create/Edit Exam Modal
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamItem | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ExamItem | null>(null);
  const [archiving, setArchiving] = useState(false);

  // Controlled Admin Correction Modal (for published exams)
  const [correctRow, setCorrectRow] = useState<
    ExamMarksSheetData["rows"][number] | null
  >(null);
  const [corrMarks, setCorrMarks] = useState("");
  const [corrReason, setCorrReason] = useState("");
  const [corrRemarks, setCorrRemarks] = useState("");
  const [correcting, setCorrecting] = useState(false);

  const form = useForm<ExamFormValues>({
    resolver: zodResolver(examFormSchema),
    defaultValues: {
      title: "",
      examType: "MONTHLY",
      subject: "Physics",
      courseId: "",
      batchId: "",
      examDate: new Date().toISOString().slice(0, 10),
      durationMinutes: 60,
      totalMarks: 100,
      passMarks: 40,
      description: "",
    },
  });

  const loadExamsAndMeta = useCallback(async () => {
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
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (courseFilter !== "ALL") params.set("courseId", courseFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const [eRes, cRes, bRes, myRes] = await Promise.all([
        apiFetch<ExamItem[]>(`/exams?${params.toString()}`, { token }),
        isStaff
          ? apiFetch<CourseItem[]>("/courses?limit=100", { token })
          : Promise.resolve({ data: [] as CourseItem[] }),
        canManageMarks
          ? apiFetch<BatchItem[]>("/batches?limit=100", { token })
          : Promise.resolve({ data: [] as BatchItem[] }),
        isPortalViewer
          ? apiFetch<StudentExamResultItem[]>(
              `/exams/results/my${studentFilter !== "ALL" ? `?studentId=${studentFilter}` : ""}`,
              { token }
            )
          : Promise.resolve({ data: [] as StudentExamResultItem[] }),
      ]);

      examsRef.current = eRes.data;
      setExams(eRes.data);
      setCourses(cRes.data);
      setBatches(bRes.data);
      setMyResults(myRes.data);

      const firstPub = eRes.data.find((x) => x.status === "PUBLISHED");
      setSelectedExamId((prev) => {
        if (prev && eRes.data.some((x) => x.id === prev)) return prev;
        return (isPortalViewer ? firstPub : eRes.data[0])?.id ?? "";
      });
    } catch (err) {
      setError({ err });
    } finally {
      setLoading(false);
    }
  }, [token, user, courseFilter, statusFilter, studentFilter, isStaff, canManageMarks, isPortalViewer]);

  useEffect(() => {
    void loadExamsAndMeta();
  }, [loadExamsAndMeta]);

  const loadMarksSheet = useCallback(async () => {
    if (!token || !canManageMarks || !selectedExamId) return;
    if (!examsRef.current.some((e) => e.id === selectedExamId)) return;
    setSheetLoading(true);
    try {
      const res = await apiFetch<ExamMarksSheetData>(
        `/exams/${selectedExamId}/marks-sheet`,
        { token }
      );
      setMarksSheet(res.data);
      const next: Record<string, { marks: string; remarks: string }> = {};
      for (const r of res.data.rows) {
        next[r.studentId] = {
          marks: r.marksObtained !== null ? String(r.marksObtained) : "",
          remarks: r.remarks ?? "",
        };
      }
      setMarksDraft(next);
    } catch (err) {
      toast.error(
        langRef.current.apiErrorMessage(err, langRef.current.t.exams.loadSheetFailed)
      );
    } finally {
      setSheetLoading(false);
    }
  }, [token, canManageMarks, selectedExamId]);

  const loadMeritList = useCallback(async () => {
    if (!token || !selectedExamId) return;
    const examObj = examsRef.current.find((e) => e.id === selectedExamId);
    if (!examObj) return;
    if (isPortalViewer && examObj.status !== "PUBLISHED") {
      setMeritData(null);
      return;
    }
    setMeritLoading(true);
    try {
      const res = await apiFetch<ExamMeritListData>(
        `/exams/${selectedExamId}/merit-list`,
        { token }
      );
      setMeritData(res.data);
    } catch {
      setMeritData(null);
    } finally {
      setMeritLoading(false);
    }
  }, [token, selectedExamId, isPortalViewer]);

  useEffect(() => {
    if (canManageMarks && staffTab === "marks") void loadMarksSheet();
    if (
      (canManageMarks && staffTab === "merit") ||
      (isPortalViewer && portalTab === "merit")
    ) {
      void loadMeritList();
    }
  }, [
    canManageMarks,
    isPortalViewer,
    staffTab,
    portalTab,
    loadMarksSheet,
    loadMeritList,
  ]);

  function openCreateExam() {
    const defaultBatch = batches[0];
    const defaultCourse = defaultBatch?.course.id ?? courses[0]?.id ?? "";
    setEditingExam(null);
    form.reset({
      title: "",
      examType: "MONTHLY",
      subject: "Physics",
      courseId: defaultCourse,
      batchId: defaultBatch?.id ?? "",
      examDate: new Date().toISOString().slice(0, 10),
      durationMinutes: 60,
      totalMarks: 100,
      passMarks: 40,
      description: "",
    });
    setExamModalOpen(true);
  }

  function openEditExam(exam: ExamItem) {
    setEditingExam(exam);
    form.reset({
      title: exam.title,
      examType: exam.examType,
      subject: exam.subject,
      courseId: exam.courseId,
      batchId: exam.batchId,
      examDate: exam.examDate.slice(0, 10),
      durationMinutes: exam.durationMinutes ?? 60,
      totalMarks: exam.totalMarks,
      passMarks: exam.passMarks,
      description: exam.description ?? "",
    });
    setExamModalOpen(true);
  }

  async function onSubmitExam(values: ExamFormValues) {
    if (!token) return;
    try {
      const payload = {
        ...values,
        description: values.description?.trim() || null,
      };
      if (editingExam) {
        await apiFetch(`/exams/${editingExam.id}`, {
          method: "PATCH",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.exams.updatedToast);
      } else {
        const res = await apiFetch<ExamItem>("/exams", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        setSelectedExamId(res.data.id);
        toast.success(t.exams.scheduledToast);
      }
      setExamModalOpen(false);
      await loadExamsAndMeta();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.exams.saveExamFailed));
    }
  }

  async function handleSaveMarks() {
    if (!token || !marksSheet) return;
    const records: Array<{
      studentId: string;
      marksObtained: number;
      remarks: string | null;
    }> = [];

    for (const row of marksSheet.rows) {
      const draft = marksDraft[row.studentId];
      if (!draft || draft.marks.trim() === "") continue;
      const num = Number(draft.marks);
      if (
        Number.isNaN(num) ||
        num < 0 ||
        num > marksSheet.exam.totalMarks
      ) {
        toast.error(
          t.exams.invalidMarkRange(
            row.fullName,
            fmtNumber(marksSheet.exam.totalMarks)
          )
        );
        return;
      }
      records.push({
        studentId: row.studentId,
        marksObtained: num,
        remarks: draft.remarks.trim() || null,
      });
    }

    if (records.length === 0) {
      toast.error(t.exams.enterMarksFirst);
      return;
    }

    setSavingMarks(true);
    try {
      await apiFetch(`/exams/${marksSheet.exam.id}/marks`, {
        method: "POST",
        token,
        body: JSON.stringify({ records }),
      });
      toast.success(t.exams.marksSavedToast(fmtNumber(records.length)));
      await Promise.all([loadMarksSheet(), loadExamsAndMeta()]);
    } catch (err) {
      toast.error(apiErrorMessage(err, t.exams.marksSaveFailed));
    } finally {
      setSavingMarks(false);
    }
  }

  async function handlePublishToggle(exam: ExamItem, publish: boolean) {
    if (!token) return;
    try {
      await apiFetch(`/exams/${exam.id}/publish`, {
        method: "POST",
        token,
        body: JSON.stringify({ publish }),
      });
      toast.success(
        publish
          ? t.exams.publishedToast(exam.title)
          : t.exams.unpublishedToast(exam.title)
      );
      await loadExamsAndMeta();
      if (canManageMarks && staffTab === "marks") {
        await loadMarksSheet();
      } else if (
        (canManageMarks && staffTab === "merit") ||
        (isPortalViewer && portalTab === "merit")
      ) {
        await loadMeritList();
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, t.exams.statusUpdateFailed));
    }
  }

  async function handleControlledCorrection() {
    if (!token || !marksSheet || !correctRow || !correctRow.resultId) return;
    const num = Number(corrMarks);
    if (
      Number.isNaN(num) ||
      num < 0 ||
      num > marksSheet.exam.totalMarks
    ) {
      toast.error(
        t.exams.correctionInvalidMarks(fmtNumber(marksSheet.exam.totalMarks))
      );
      return;
    }
    if (corrReason.trim().length < 5) {
      toast.error(t.exams.correctionNeedReason);
      return;
    }
    setCorrecting(true);
    try {
      await apiFetch(
        `/exams/${marksSheet.exam.id}/results/${correctRow.resultId}/correct`,
        {
          method: "PATCH",
          token,
          body: JSON.stringify({
            marksObtained: num,
            reason: corrReason.trim(),
            remarks: corrRemarks.trim() || null,
          }),
        }
      );
      toast.success(t.exams.correctedToast(correctRow.fullName));
      setCorrectRow(null);
      await Promise.all([loadMarksSheet(), loadMeritList()]);
    } catch (err) {
      toast.error(apiErrorMessage(err, t.exams.correctionFailed));
    } finally {
      setCorrecting(false);
    }
  }

  async function handleArchiveExam() {
    if (!token || !archiveTarget) return;
    setArchiving(true);
    try {
      await apiFetch(`/exams/${archiveTarget.id}`, {
        method: "DELETE",
        token,
      });
      const archivedId = archiveTarget.id;
      examsRef.current = examsRef.current.filter((e) => e.id !== archivedId);
      setExams(examsRef.current);
      toast.success(t.exams.archivedToast);
      if (selectedExamId === archivedId) setSelectedExamId("");
      if (marksSheet?.exam.id === archivedId) setMarksSheet(null);
      if (meritData?.exam.id === archivedId) setMeritData(null);
      setArchiveTarget(null);
      await loadExamsAndMeta();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.exams.archiveFailed));
    } finally {
      setArchiving(false);
    }
  }

  const stats = useMemo(() => {
    const published = exams.filter((e) => e.status === "PUBLISHED").length;
    const scheduled = exams.filter(
      (e) => e.status === "SCHEDULED" || e.status === "ONGOING"
    ).length;
    const completed = exams.filter((e) => e.status === "COMPLETED").length;
    return { total: exams.length, published, scheduled, completed };
  }, [exams]);

  const formCourseId = form.watch("courseId");
  const availableCoursesForModal =
    courses.length > 0
      ? courses
      : Array.from(
          new Map(batches.map((b) => [b.course.id, b.course])).values()
        ).map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          category: "",
          description: null,
          durationMonths: 6,
          monthlyFee: 0,
          admissionFee: 0,
          isActive: true,
        }));
  const modalBatches = batches.filter(
    (b) => !formCourseId || b.course.id === formCourseId
  );

  const examColumns: DataTableColumn<ExamItem>[] = [
    {
      key: "exam",
      header: t.exams.colExam,
      render: (e) => (
        <div>
          <p className="font-medium text-slate-900">{e.title}</p>
          <p className="text-xs text-slate-500">
            {e.subject} • {examTypeLabel(e.examType)} •{" "}
            {fmtNumber(e.durationMinutes ?? 60)} {t.exams.minUnit}
          </p>
        </div>
      ),
    },
    {
      key: "batch",
      header: t.exams.colCourseBatch,
      render: (e) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{e.batch.name}</p>
          <p className="text-slate-500">{e.course.name}</p>
        </div>
      ),
    },
    {
      key: "marks",
      header: t.exams.colDateMarks,
      render: (e) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{fmtDate(e.examDate)}</p>
          <p className="text-slate-500">
            {t.exams.totalPassMarksLine(
              fmtNumber(e.totalMarks),
              fmtNumber(e.passMarks)
            )}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: t.exams.colStatusEntries,
      render: (e) => (
        <div className="space-y-1">
          <StatusBadge status={e.status} />
          <p className="text-[11px] text-slate-500">
            {t.exams.gradedCount(
              fmtNumber(e._count.examResults),
              fmtNumber(e.batch._count.studentBatches)
            )}
          </p>
        </div>
      ),
    },
    {
      key: "actions",
      header: t.common.actions,
      className: "text-right",
      render: (e) => (
        <div className="flex flex-wrap justify-end gap-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSelectedExamId(e.id);
              setStaffTab("marks");
            }}
          >
            <ClipboardEdit className="h-3.5 w-3.5" />
            {t.exams.marksBtn}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setSelectedExamId(e.id);
              setStaffTab("merit");
            }}
            title={t.exams.viewMeritTooltip}
          >
            <Trophy className="h-3.5 w-3.5 text-amber-600" />
          </Button>
          {isStaff && e.status !== "PUBLISHED" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void handlePublishToggle(e, true)}
              title={t.exams.publishResultsTooltip}
            >
              <Send className="h-3.5 w-3.5 text-emerald-600" />
            </Button>
          ) : null}
          {isStaff && e.status === "PUBLISHED" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void handlePublishToggle(e, false)}
              title={t.exams.unpublishResultsTooltip}
            >
              <Undo2 className="h-3.5 w-3.5 text-amber-600" />
            </Button>
          ) : null}
          {e.status !== "PUBLISHED" ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => openEditExam(e)}
              title={t.common.edit}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          {isStaff ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-rose-600 hover:text-rose-700"
              onClick={() => setArchiveTarget(e)}
              title={t.common.archive}
            >
              <Archive className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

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
            title={t.exams.pageTitle}
            description={canManageMarks ? t.exams.staffDesc : t.exams.portalDesc}
            actions={
              canManageMarks ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={openCreateExam}>
                    <Plus className="h-4 w-4" />
                    {t.exams.scheduleExam}
                  </Button>
                </div>
              ) : null
            }
          />

          {error ? (
            <ErrorState
              message={apiErrorMessage(error.err, t.exams.loadFailed)}
              onRetry={() => void loadExamsAndMeta()}
            />
          ) : null}

          {canManageMarks ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                  title={t.exams.totalExams}
                  value={fmtNumber(stats.total)}
                  icon={ClipboardList}
                  tone="indigo"
                />
                <StatCard
                  title={t.exams.publishedResultsCard}
                  value={fmtNumber(stats.published)}
                  subtitle={t.exams.publishedVisibleSubtitle}
                  icon={CheckCircle2}
                  tone="emerald"
                />
                <StatCard
                  title={t.exams.completedDraft}
                  value={fmtNumber(stats.completed)}
                  subtitle={t.exams.readyForPublishing}
                  icon={Award}
                  tone="amber"
                />
                <StatCard
                  title={t.exams.scheduledCard}
                  value={fmtNumber(stats.scheduled)}
                  subtitle={t.exams.upcomingAssessments}
                  icon={Trophy}
                  tone="indigo"
                />
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setStaffTab("exams")}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                    staffTab === "exams"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {t.exams.tabExaminations}
                </button>
                <button
                  type="button"
                  onClick={() => setStaffTab("marks")}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                    staffTab === "marks"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {t.exams.tabMarksEntry}
                </button>
                <button
                  type="button"
                  onClick={() => setStaffTab("merit")}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                    staffTab === "merit"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {t.exams.tabMeritList}
                </button>
              </div>

              {staffTab === "exams" ? (
                <DataTable
                  data={exams}
                  columns={examColumns}
                  keyExtractor={(e) => e.id}
                  isLoading={loading}
                  searchPlaceholder={t.exams.searchExamsPlaceholder}
                  searchFilter={(e, q) =>
                    e.title.toLowerCase().includes(q) ||
                    e.subject.toLowerCase().includes(q) ||
                    e.batch.name.toLowerCase().includes(q)
                  }
                  toolbarExtra={
                    <>
                      {courses.length > 0 ? (
                        <select
                          value={courseFilter}
                          onChange={(e) => setCourseFilter(e.target.value)}
                          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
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
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      >
                        <option value="ALL">{t.common.allStatuses}</option>
                        {EXAM_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {statusLabel(s)}
                          </option>
                        ))}
                      </select>
                    </>
                  }
                  emptyTitle={t.exams.emptyExamsTitle}
                  emptyDescription={t.exams.emptyExamsDesc}
                />
              ) : null}

              {staffTab === "marks" ? (
                <Card className="overflow-hidden">
                  <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle>{t.exams.marksSheetTitle}</CardTitle>
                      <CardDescription>
                        {marksSheet
                          ? t.exams.marksSheetMeta(
                              marksSheet.exam.title,
                              marksSheet.exam.batch.name,
                              fmtNumber(marksSheet.exam.totalMarks),
                              fmtNumber(marksSheet.exam.passMarks)
                            )
                          : t.exams.selectExamPrompt}
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedExamId}
                        onChange={(e) => setSelectedExamId(e.target.value)}
                        className="h-9 max-w-xs rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      >
                        {exams.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.title} ({statusLabel(e.status)})
                          </option>
                        ))}
                      </select>
                      {marksSheet && marksSheet.exam.status !== "PUBLISHED" ? (
                        <Button
                          disabled={savingMarks}
                          onClick={() => void handleSaveMarks()}
                        >
                          <Save className="h-4 w-4" />
                          {savingMarks
                            ? t.exams.savingMarks
                            : t.exams.saveMarks}
                        </Button>
                      ) : null}
                      {isStaff &&
                      marksSheet &&
                      marksSheet.exam.status !== "PUBLISHED" ? (
                        <Button
                          variant="outline"
                          onClick={() => {
                            const ex = exams.find(
                              (e) => e.id === marksSheet.exam.id
                            );
                            if (ex) void handlePublishToggle(ex, true);
                          }}
                        >
                          <Send className="h-4 w-4 text-emerald-600" />
                          {t.exams.publish}
                        </Button>
                      ) : null}
                    </div>
                  </CardHeader>

                  {marksSheet?.exam.status === "PUBLISHED" ? (
                    <div className="mx-6 mb-4 flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                      <span className="flex items-center gap-2">
                        <Lock className="h-4 w-4 shrink-0" />
                        {isStaff
                          ? t.exams.publishedLockedNoticeStaff
                          : t.exams.publishedLockedNoticeTeacher}
                      </span>
                    </div>
                  ) : null}

                  {sheetLoading ? (
                    <TableSkeleton />
                  ) : !marksSheet || marksSheet.rows.length === 0 ? (
                    <CardContent>
                      <EmptyState
                        title={t.exams.noEligibleTitle}
                        description={t.exams.noEligibleDesc}
                      />
                    </CardContent>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>{t.exams.colStudent}</TableHead>
                          <TableHead>
                            {t.exams.colMarksOutOf(
                              fmtNumber(marksSheet.exam.totalMarks)
                            )}
                          </TableHead>
                          <TableHead>{t.exams.colPercent}</TableHead>
                          <TableHead>{t.exams.colGrade}</TableHead>
                          <TableHead>{t.common.status}</TableHead>
                          <TableHead>{t.exams.colRemarks}</TableHead>
                          {isStaff && marksSheet.exam.status === "PUBLISHED" ? (
                            <TableHead className="text-right">
                              {t.exams.colCorrection}
                            </TableHead>
                          ) : null}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {marksSheet.rows.map((r) => {
                          const isLocked =
                            marksSheet.exam.status === "PUBLISHED";
                          const raw = marksDraft[r.studentId]?.marks ?? "";
                          const num = raw.trim() === "" ? null : Number(raw);
                          const livePct =
                            num !== null && !Number.isNaN(num)
                              ? Number(
                                  (
                                    (num / marksSheet.exam.totalMarks) *
                                    100
                                  ).toFixed(1)
                                )
                              : r.percentage;
                          const livePass =
                            num !== null && !Number.isNaN(num)
                              ? num >= marksSheet.exam.passMarks
                              : r.isPassed;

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
                                <Input
                                  type="number"
                                  step="0.5"
                                  min={0}
                                  max={marksSheet.exam.totalMarks}
                                  disabled={isLocked}
                                  value={raw}
                                  onChange={(e) =>
                                    setMarksDraft((prev) => ({
                                      ...prev,
                                      [r.studentId]: {
                                        marks: e.target.value,
                                        remarks:
                                          prev[r.studentId]?.remarks ?? "",
                                      },
                                    }))
                                  }
                                  className="h-8 w-24 text-xs"
                                />
                              </TableCell>
                              <TableCell className="text-xs font-medium">
                                {livePct !== null ? fmtPercent(livePct) : "—"}
                              </TableCell>
                              <TableCell>
                                {r.grade ? (
                                  <Badge variant="outline">{r.grade}</Badge>
                                ) : (
                                  "—"
                                )}
                              </TableCell>
                              <TableCell>
                                {livePass === null ? (
                                  <span className="text-xs text-slate-400">
                                    {statusLabel("PENDING")}
                                  </span>
                                ) : (
                                  <Badge
                                    variant={
                                      livePass ? "success" : "destructive"
                                    }
                                  >
                                    {livePass
                                      ? statusLabel("PASS")
                                      : statusLabel("FAIL")}
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell>
                                <Input
                                  disabled={isLocked}
                                  value={
                                    marksDraft[r.studentId]?.remarks ?? ""
                                  }
                                  onChange={(e) =>
                                    setMarksDraft((prev) => ({
                                      ...prev,
                                      [r.studentId]: {
                                        marks: prev[r.studentId]?.marks ?? "",
                                        remarks: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder={t.exams.remarkPlaceholder}
                                  className="h-8 max-w-[180px] text-xs"
                                />
                              </TableCell>
                              {isStaff && isLocked ? (
                                <TableCell className="text-right">
                                  {r.resultId ? (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setCorrectRow(r);
                                        setCorrMarks(
                                          r.marksObtained !== null
                                            ? String(r.marksObtained)
                                            : ""
                                        );
                                        setCorrReason("");
                                        setCorrRemarks(r.remarks ?? "");
                                      }}
                                    >
                                      <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                                      {t.exams.correctBtn}
                                    </Button>
                                  ) : (
                                    "—"
                                  )}
                                </TableCell>
                              ) : null}
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </Card>
              ) : null}

              {staffTab === "merit" ? (
                <MeritListSection
                  exams={exams}
                  selectedExamId={selectedExamId}
                  onSelectExam={setSelectedExamId}
                  meritData={meritData}
                  loading={meritLoading}
                />
              ) : null}
            </>
          ) : (
            /* STUDENT & GUARDIAN PORTAL VIEW */
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setPortalTab("results")}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                      portalTab === "results"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {t.exams.tabMyResults(fmtNumber(myResults.length))}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPortalTab("merit")}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                      portalTab === "merit"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {t.exams.tabPortalMerit}
                  </button>
                </div>

                {user?.role === "GUARDIAN" &&
                (user.linkedStudents?.length ?? 0) > 0 ? (
                  <select
                    value={studentFilter}
                    onChange={(e) => setStudentFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allLinkedStudents}</option>
                    {user.linkedStudents?.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.studentCode})
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>

              {portalTab === "results" ? (
                <Card className="overflow-hidden">
                  <CardHeader>
                    <CardTitle>{t.exams.portalResultsTitle}</CardTitle>
                    <CardDescription>
                      {t.exams.portalResultsDesc}
                    </CardDescription>
                  </CardHeader>
                  {loading ? (
                    <TableSkeleton />
                  ) : myResults.length === 0 ? (
                    <CardContent>
                      <EmptyState
                        title={t.exams.noPortalResultsTitle}
                        description={t.exams.noPortalResultsDesc}
                      />
                    </CardContent>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TableHead>{t.exams.colExam}</TableHead>
                          {user?.role === "GUARDIAN" ? (
                            <TableHead>{t.exams.colStudent}</TableHead>
                          ) : null}
                          <TableHead>{t.exams.colDate}</TableHead>
                          <TableHead>{t.exams.colScore}</TableHead>
                          <TableHead>{t.exams.colPercentage}</TableHead>
                          <TableHead>{t.exams.colGrade}</TableHead>
                          <TableHead>{t.exams.colRank}</TableHead>
                          <TableHead>{t.common.status}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {myResults.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell>
                              <p className="font-medium text-slate-900">
                                {r.examination.title}
                              </p>
                              <p className="text-xs text-slate-500">
                                {r.examination.subject} •{" "}
                                {r.examination.batch.name}
                              </p>
                            </TableCell>
                            {user?.role === "GUARDIAN" ? (
                              <TableCell className="text-xs">
                                <p className="font-medium text-slate-800">
                                  {r.student.fullName}
                                </p>
                                <p className="font-mono text-slate-500">
                                  {r.student.studentCode}
                                </p>
                              </TableCell>
                            ) : null}
                            <TableCell className="text-xs">
                              {fmtDate(r.examination.examDate)}
                            </TableCell>
                            <TableCell className="font-semibold text-slate-900">
                              {fmtNumber(r.marksObtained)} /{" "}
                              {fmtNumber(r.examination.totalMarks)}
                            </TableCell>
                            <TableCell>{fmtPercent(r.percentage)}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{r.grade}</Badge>
                            </TableCell>
                            <TableCell className="font-semibold text-indigo-700">
                              {r.rank ? `#${fmtNumber(r.rank)}` : "—"}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  r.isPassed ? "success" : "destructive"
                                }
                              >
                                {r.isPassed
                                  ? statusLabel("PASSED")
                                  : statusLabel("FAILED")}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </Card>
              ) : (
                <MeritListSection
                  exams={exams}
                  selectedExamId={selectedExamId}
                  onSelectExam={setSelectedExamId}
                  meritData={meritData}
                  loading={meritLoading}
                  portalMode
                />
              )}
            </>
          )}
        </div>

        {/* Schedule / Edit Exam Modal */}
        <Dialog open={examModalOpen} onOpenChange={setExamModalOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingExam
                  ? t.exams.editModalTitle
                  : t.exams.createModalTitle}
              </DialogTitle>
              <DialogDescription>{t.exams.modalDesc}</DialogDescription>
            </DialogHeader>
            <form
              onSubmit={form.handleSubmit(onSubmitExam)}
              className="space-y-4"
            >
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.exams.titleLabel}
                </label>
                <Input
                  {...form.register("title")}
                  placeholder="HSC Physics Chapter 1–3 Monthly Test"
                />
                {form.formState.errors.title ? (
                  <p className="text-xs text-rose-600">
                    {form.formState.errors.title.message}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.examTypeLabel}
                  </label>
                  <select
                    {...form.register("examType")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    {EXAM_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {examTypeLabel(type)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.subjectLabel}
                  </label>
                  <Input {...form.register("subject")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.courseLabel}
                  </label>
                  <select
                    {...form.register("courseId")}
                    onChange={(e) => {
                      form.setValue("courseId", e.target.value);
                      const firstMatch = batches.find(
                        (b) => b.course.id === e.target.value
                      );
                      form.setValue("batchId", firstMatch?.id ?? "");
                    }}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="">{t.common.selectOption}</option>
                    {availableCoursesForModal.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.batchLabel}
                  </label>
                  <select
                    {...form.register("batchId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="">{t.common.selectOption}</option>
                    {modalBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.examDateLabel}
                  </label>
                  <Input type="date" {...form.register("examDate")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.durationLabel}
                  </label>
                  <Input
                    type="number"
                    {...form.register("durationMinutes")}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.totalMarksLabel}
                  </label>
                  <Input type="number" {...form.register("totalMarks")} />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.passMarksLabel}
                  </label>
                  <Input type="number" {...form.register("passMarks")} />
                  {form.formState.errors.passMarks ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.passMarks.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.exams.descriptionLabel}
                  </label>
                  <Input {...form.register("description")} />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setExamModalOpen(false)}
                >
                  {t.common.cancel}
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting
                    ? t.common.saving
                    : editingExam
                      ? t.common.saveChanges
                      : t.exams.createExamSubmit}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Controlled Post-Publish Correction Dialog */}
        <Dialog
          open={correctRow !== null}
          onOpenChange={(o) => {
            if (!o) setCorrectRow(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.exams.correctionDialogTitle}</DialogTitle>
              <DialogDescription>
                {correctRow
                  ? t.exams.correctionDialogDesc(
                      correctRow.fullName,
                      correctRow.studentCode
                    )
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.exams.correctedMarksLabel(
                    fmtNumber(marksSheet?.exam.totalMarks ?? 0)
                  )}
                </label>
                <Input
                  type="number"
                  step="0.5"
                  value={corrMarks}
                  onChange={(e) => setCorrMarks(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.exams.auditReasonLabel}
                </label>
                <Input
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder={t.exams.auditReasonPlaceholder}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.exams.colRemarks}
                </label>
                <Input
                  value={corrRemarks}
                  onChange={(e) => setCorrRemarks(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCorrectRow(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={correcting}
                onClick={() => void handleControlledCorrection()}
              >
                {correcting ? t.exams.updating : t.exams.applyCorrection}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={archiveTarget !== null}
          onOpenChange={(o) => {
            if (!o) setArchiveTarget(null);
          }}
          title={t.exams.archiveTitle}
          description={t.exams.archiveDesc(archiveTarget?.title ?? "")}
          confirmLabel={t.common.archive}
          variant="destructive"
          isPending={archiving}
          onConfirm={handleArchiveExam}
        />
      </AppShell>
    </RoleGuard>
  );
}

function MeritListSection({
  exams,
  selectedExamId,
  onSelectExam,
  meritData,
  loading,
  portalMode = false,
}: {
  exams: ExamItem[];
  selectedExamId: string;
  onSelectExam: (id: string) => void;
  meritData: ExamMeritListData | null;
  loading: boolean;
  portalMode?: boolean;
}) {
  const { t, fmtNumber, fmtPercent, statusLabel } = useLanguage();
  const currentExam = exams.find((e) => e.id === selectedExamId);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>{t.exams.meritTitle}</CardTitle>
          <CardDescription>{t.exams.meritDesc}</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <select
            value={selectedExamId}
            onChange={(e) => onSelectExam(e.target.value)}
            className="h-9 max-w-xs rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
          >
            {exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title} ({statusLabel(e.status)})
              </option>
            ))}
          </select>
          {meritData && meritData.meritList.length > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" />
              {t.common.print}
            </Button>
          ) : null}
        </div>
      </CardHeader>

      {portalMode && currentExam && currentExam.status !== "PUBLISHED" ? (
        <CardContent>
          <EmptyState
            title={t.exams.notPublishedTitle}
            description={t.exams.notPublishedDesc}
          />
        </CardContent>
      ) : loading ? (
        <TableSkeleton />
      ) : !meritData || meritData.meritList.length === 0 ? (
        <CardContent>
          <EmptyState
            title={t.exams.noMeritTitle}
            description={t.exams.noMeritDesc}
          />
        </CardContent>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 px-6 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-3 text-xs">
              <p className="text-slate-500">{t.exams.appeared}</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900">
                {fmtNumber(meritData.statistics.totalAppeared)}
              </p>
            </div>
            <div className="rounded-lg bg-emerald-50/70 p-3 text-xs">
              <p className="text-emerald-700">{t.exams.passRate}</p>
              <p className="mt-0.5 text-lg font-bold text-emerald-900">
                {fmtPercent(meritData.statistics.passRate)} (
                {fmtNumber(meritData.statistics.passedCount)}/
                {fmtNumber(meritData.statistics.totalAppeared)})
              </p>
            </div>
            <div className="rounded-lg bg-indigo-50/70 p-3 text-xs">
              <p className="text-indigo-700">{t.exams.highestScore}</p>
              <p className="mt-0.5 text-lg font-bold text-indigo-900">
                {fmtNumber(meritData.statistics.highestMarks)} /{" "}
                {fmtNumber(meritData.exam.totalMarks)}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50/70 p-3 text-xs">
              <p className="text-amber-700">{t.exams.batchAverage}</p>
              <p className="mt-0.5 text-lg font-bold text-amber-900">
                {fmtNumber(meritData.statistics.averageMarks)}
              </p>
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>{t.exams.colPosition}</TableHead>
                <TableHead>{t.exams.colStudent}</TableHead>
                <TableHead>{t.exams.colObtained}</TableHead>
                <TableHead>{t.exams.colPercentage}</TableHead>
                <TableHead>{t.exams.colGrade}</TableHead>
                <TableHead>{t.exams.colResult}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {meritData.meritList.map((m) => (
                <TableRow key={m.id}>
                  <TableCell>
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                        m.rank === 1
                          ? "bg-amber-100 text-amber-800"
                          : m.rank === 2 || m.rank === 3
                            ? "bg-indigo-100 text-indigo-800"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      #{m.rank !== null ? fmtNumber(m.rank) : "—"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-slate-900">{m.fullName}</p>
                    <p className="font-mono text-xs text-slate-500">
                      {m.studentCode}
                    </p>
                  </TableCell>
                  <TableCell className="font-semibold text-slate-900">
                    {fmtNumber(m.marksObtained)} / {fmtNumber(m.totalMarks)}
                  </TableCell>
                  <TableCell>{fmtPercent(m.percentage)}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{m.grade}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={m.isPassed ? "success" : "destructive"}>
                      {m.isPassed ? statusLabel("PASS") : statusLabel("FAIL")}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Card>
  );
}
