"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Archive,
  ArrowRightCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FilePlus2,
  GraduationCap,
  Pencil,
  Plus,
  UserCheck,
  UserPlus,
  XCircle,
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
import type { TranslationDictionary } from "@/i18n/types";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
import type {
  AdmissionApplicationItem,
  AdmissionInquiryItem,
  AdmissionOverview,
  BatchItem,
  CourseItem,
} from "@/types/phase4";

function buildInquirySchema(t: TranslationDictionary) {
  return z.object({
    applicantName: z
      .string()
      .trim()
      .min(2, t.common.validation.minChars(2))
      .max(120),
    phone: z.string().trim().min(6, t.common.validation.minChars(6)).max(30),
    email: z
      .union([z.literal(""), z.string().trim().email(t.common.validation.invalidEmail)])
      .optional(),
    guardianName: z.string().trim().max(120).optional(),
    guardianPhone: z.string().trim().max(30).optional(),
    interestedCourseId: z.string().optional(),
    source: z.enum(["WEBSITE", "WALK_IN", "PHONE", "FACEBOOK", "REFERRAL"]),
    status: z.enum([
      "NEW",
      "CONTACTED",
      "INTERESTED",
      "ENROLLED",
      "NOT_INTERESTED",
    ]),
    followUpNotes: z.string().trim().max(1000).optional(),
    nextFollowUpDate: z.string().optional(),
  });
}

type InquiryFormValues = z.infer<ReturnType<typeof buildInquirySchema>>;

function buildApplicationSchema(t: TranslationDictionary) {
  return z.object({
    applicantName: z
      .string()
      .trim()
      .min(2, t.common.validation.minChars(2))
      .max(120),
    phone: z.string().trim().min(6, t.common.validation.minChars(6)).max(30),
    email: z
      .union([z.literal(""), z.string().trim().email(t.common.validation.invalidEmail)])
      .optional(),
    address: z.string().trim().max(255).optional(),
    gender: z.string().optional(),
    guardianName: z
      .string()
      .trim()
      .min(2, t.common.validation.minChars(2))
      .max(120),
    guardianPhone: z
      .string()
      .trim()
      .min(6, t.common.validation.minChars(6))
      .max(30),
    guardianRelation: z.string().trim().min(2).max(50),
    courseId: z.string().min(1, t.common.validation.selectCourse),
    preferredBatchId: z.string().optional(),
    decisionNotes: z.string().trim().max(500).optional(),
  });
}

type ApplicationFormValues = z.infer<ReturnType<typeof buildApplicationSchema>>;

const INQ_SOURCES = ["WALK_IN", "WEBSITE", "PHONE", "FACEBOOK", "REFERRAL"] as const;
const INQ_STATUSES = [
  "NEW",
  "CONTACTED",
  "INTERESTED",
  "ENROLLED",
  "NOT_INTERESTED",
] as const;
const APP_STATUSES = [
  "PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
  "ADMITTED",
] as const;

export default function AdmissionsPage() {
  const { user, token } = useAuth();
  const {
    t,
    fmtCurrency,
    fmtNumber,
    fmtDate,
    fmtDateTime,
    statusLabel,
    inquirySourceLabel,
    genderLabel,
    apiErrorMessage,
  } = useLanguage();
  const allowed =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";

  const inquirySchema = useMemo(() => buildInquirySchema(t), [t]);
  const applicationSchema = useMemo(() => buildApplicationSchema(t), [t]);

  const [tab, setTab] = useState<"enquiries" | "applications">("enquiries");
  const [overview, setOverview] = useState<AdmissionOverview | null>(null);
  const [inquiries, setInquiries] = useState<AdmissionInquiryItem[]>([]);
  const [applications, setApplications] = useState<AdmissionApplicationItem[]>(
    []
  );
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);

  const [inqStatusFilter, setInqStatusFilter] = useState("ALL");
  const [inqSourceFilter, setInqSourceFilter] = useState("ALL");
  const [appStatusFilter, setAppStatusFilter] = useState("ALL");
  const [appCourseFilter, setAppCourseFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Enquiry modal
  const [inqModalOpen, setInqModalOpen] = useState(false);
  const [editingInq, setEditingInq] = useState<AdmissionInquiryItem | null>(
    null
  );
  const [archiveInq, setArchiveInq] = useState<AdmissionInquiryItem | null>(
    null
  );

  // Convert enquiry -> application modal
  const [convertTarget, setConvertTarget] =
    useState<AdmissionInquiryItem | null>(null);
  const [convCourseId, setConvCourseId] = useState("");
  const [convBatchId, setConvBatchId] = useState("");
  const [convGuardianName, setConvGuardianName] = useState("");
  const [convGuardianPhone, setConvGuardianPhone] = useState("");
  const [convGuardianRel, setConvGuardianRel] = useState("Father");
  const [converting, setConverting] = useState(false);

  // Application create modal & detail modal
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [detailApp, setDetailApp] = useState<AdmissionApplicationItem | null>(
    null
  );
  const [archiveApp, setArchiveApp] = useState<AdmissionApplicationItem | null>(
    null
  );

  // Review / Approval modal
  const [reviewTarget, setReviewTarget] =
    useState<AdmissionApplicationItem | null>(null);
  const [reviewDecision, setReviewDecision] = useState<
    "UNDER_REVIEW" | "APPROVED" | "REJECTED"
  >("APPROVED");
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewing, setReviewing] = useState(false);

  // Enrollment modal
  const [enrollTarget, setEnrollTarget] =
    useState<AdmissionApplicationItem | null>(null);
  const [enrollCourseId, setEnrollCourseId] = useState("");
  const [enrollBatchIds, setEnrollBatchIds] = useState<string[]>([]);
  const [enrollCreateFee, setEnrollCreateFee] = useState(true);
  const [enrolling, setEnrolling] = useState(false);

  const [archiving, setArchiving] = useState(false);

  const inqForm = useForm<InquiryFormValues>({
    resolver: zodResolver(inquirySchema),
    defaultValues: {
      applicantName: "",
      phone: "+8801",
      email: "",
      guardianName: "",
      guardianPhone: "",
      interestedCourseId: "",
      source: "WALK_IN",
      status: "NEW",
      followUpNotes: "",
      nextFollowUpDate: "",
    },
  });

  const appForm = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationSchema),
    defaultValues: {
      applicantName: "",
      phone: "+8801",
      email: "",
      address: "",
      gender: "MALE",
      guardianName: "",
      guardianPhone: "+8801",
      guardianRelation: "Father",
      courseId: "",
      preferredBatchId: "",
      decisionNotes: "",
    },
  });

  const loadData = useCallback(async () => {
    if (!token || !allowed) return;
    setLoading(true);
    setError(null);
    try {
      const inqParams = new URLSearchParams({ limit: "200" });
      if (inqStatusFilter !== "ALL") inqParams.set("status", inqStatusFilter);
      if (inqSourceFilter !== "ALL") inqParams.set("source", inqSourceFilter);

      const appParams = new URLSearchParams({ limit: "200" });
      if (appStatusFilter !== "ALL") appParams.set("status", appStatusFilter);
      if (appCourseFilter !== "ALL") appParams.set("courseId", appCourseFilter);

      const [ovRes, inqRes, appRes, crsRes, bRes] = await Promise.all([
        apiFetch<AdmissionOverview>("/admissions/overview", { token }),
        apiFetch<AdmissionInquiryItem[]>(
          `/admissions/inquiries?${inqParams.toString()}`,
          { token }
        ),
        apiFetch<AdmissionApplicationItem[]>(
          `/admissions/applications?${appParams.toString()}`,
          { token }
        ),
        apiFetch<CourseItem[]>("/courses?limit=100", { token }),
        apiFetch<BatchItem[]>("/batches?limit=100", { token }),
      ]);

      setOverview(ovRes.data);
      setInquiries(inqRes.data);
      setApplications(appRes.data);
      setCourses(crsRes.data);
      setBatches(bRes.data);
    } catch (err) {
      setError(apiErrorMessage(err, t.admissions.loadFailed));
    } finally {
      setLoading(false);
    }
  }, [
    token,
    allowed,
    inqStatusFilter,
    inqSourceFilter,
    appStatusFilter,
    appCourseFilter,
    apiErrorMessage,
    t.admissions.loadFailed,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreateInquiry() {
    setEditingInq(null);
    inqForm.reset({
      applicantName: "",
      phone: "+8801",
      email: "",
      guardianName: "",
      guardianPhone: "",
      interestedCourseId: courses[0]?.id ?? "",
      source: "WALK_IN",
      status: "NEW",
      followUpNotes: "",
      nextFollowUpDate: "",
    });
    setInqModalOpen(true);
  }

  function openEditInquiry(inq: AdmissionInquiryItem) {
    setEditingInq(inq);
    inqForm.reset({
      applicantName: inq.applicantName,
      phone: inq.phone,
      email: inq.email ?? "",
      guardianName: inq.guardianName ?? "",
      guardianPhone: inq.guardianPhone ?? "",
      interestedCourseId: inq.interestedCourseId ?? "",
      source: inq.source,
      status: inq.status,
      followUpNotes: inq.followUpNotes ?? "",
      nextFollowUpDate: inq.nextFollowUpDate
        ? inq.nextFollowUpDate.slice(0, 10)
        : "",
    });
    setInqModalOpen(true);
  }

  async function onSubmitInquiry(values: InquiryFormValues) {
    if (!token) return;
    try {
      const payload = {
        applicantName: values.applicantName,
        phone: values.phone,
        email: values.email?.trim() || null,
        guardianName: values.guardianName?.trim() || null,
        guardianPhone: values.guardianPhone?.trim() || null,
        interestedCourseId: values.interestedCourseId || null,
        source: values.source,
        status: values.status,
        followUpNotes: values.followUpNotes?.trim() || null,
        nextFollowUpDate: values.nextFollowUpDate?.trim() || null,
      };
      if (editingInq) {
        await apiFetch(`/admissions/inquiries/${editingInq.id}`, {
          method: "PATCH",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.admissions.enquiryUpdatedToast);
      } else {
        await apiFetch("/admissions/inquiries", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        toast.success(t.admissions.enquiryCreatedToast);
      }
      setInqModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.admissions.enquirySaveFailed));
    }
  }

  function openConvertModal(inq: AdmissionInquiryItem) {
    const cid = inq.interestedCourseId || courses[0]?.id || "";
    const matchingBatch = batches.find((b) => b.course.id === cid);
    setConvertTarget(inq);
    setConvCourseId(cid);
    setConvBatchId(matchingBatch?.id ?? "");
    setConvGuardianName(inq.guardianName ?? "");
    setConvGuardianPhone(inq.guardianPhone ?? "");
    setConvGuardianRel("Father");
  }

  async function handleConvertEnquiry() {
    if (!token || !convertTarget) return;
    if (
      !convCourseId ||
      convGuardianName.trim().length < 2 ||
      convGuardianPhone.trim().length < 6
    ) {
      toast.error(t.admissions.selectCourseGuardianError);
      return;
    }
    setConverting(true);
    try {
      const res = await apiFetch<{ applicationRef: string }>(
        `/admissions/inquiries/${convertTarget.id}/convert-application`,
        {
          method: "POST",
          token,
          body: JSON.stringify({
            courseId: convCourseId,
            preferredBatchId: convBatchId || null,
            guardianName: convGuardianName.trim(),
            guardianPhone: convGuardianPhone.trim(),
            guardianRelation: convGuardianRel.trim() || "Guardian",
          }),
        }
      );
      toast.success(t.admissions.convertedToast(res.data.applicationRef));
      setConvertTarget(null);
      setTab("applications");
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.admissions.convertFailed));
    } finally {
      setConverting(false);
    }
  }

  function openNewApplication() {
    const firstCourse = courses[0]?.id ?? "";
    const firstBatch =
      batches.find((b) => b.course.id === firstCourse)?.id ?? "";
    appForm.reset({
      applicantName: "",
      phone: "+8801",
      email: "",
      address: "",
      gender: "MALE",
      guardianName: "",
      guardianPhone: "+8801",
      guardianRelation: "Father",
      courseId: firstCourse,
      preferredBatchId: firstBatch,
      decisionNotes: "",
    });
    setAppModalOpen(true);
  }

  async function onSubmitApplication(values: ApplicationFormValues) {
    if (!token) return;
    try {
      const res = await apiFetch<{ applicationRef: string }>(
        "/admissions/applications",
        {
          method: "POST",
          token,
          body: JSON.stringify({
            applicantName: values.applicantName,
            phone: values.phone,
            email: values.email?.trim() || null,
            address: values.address?.trim() || null,
            gender: values.gender || null,
            guardianName: values.guardianName,
            guardianPhone: values.guardianPhone,
            guardianRelation: values.guardianRelation,
            courseId: values.courseId,
            preferredBatchId: values.preferredBatchId || null,
            decisionNotes: values.decisionNotes?.trim() || null,
          }),
        }
      );
      toast.success(
        t.admissions.applicationSubmittedToast(res.data.applicationRef)
      );
      setAppModalOpen(false);
      setTab("applications");
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.admissions.applicationCreateFailed));
    }
  }

  function openReviewModal(app: AdmissionApplicationItem) {
    setReviewTarget(app);
    setReviewDecision("APPROVED");
    setReviewNotes(app.decisionNotes ?? "");
  }

  async function handleReviewSubmit() {
    if (!token || !reviewTarget) return;
    setReviewing(true);
    try {
      await apiFetch(`/admissions/applications/${reviewTarget.id}/review`, {
        method: "POST",
        token,
        body: JSON.stringify({
          decision: reviewDecision,
          decisionNotes: reviewNotes.trim() || null,
        }),
      });
      toast.success(
        t.admissions.applicationMarkedToast(statusLabel(reviewDecision))
      );
      setReviewTarget(null);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.admissions.reviewFailed));
    } finally {
      setReviewing(false);
    }
  }

  function openEnrollModal(app: AdmissionApplicationItem) {
    setEnrollTarget(app);
    setEnrollCourseId(app.courseId);
    setEnrollBatchIds(app.preferredBatchId ? [app.preferredBatchId] : []);
    setEnrollCreateFee(true);
  }

  async function handleEnrollSubmit() {
    if (!token || !enrollTarget) return;
    setEnrolling(true);
    try {
      const res = await apiFetch<{
        student: { studentCode: string; fullName: string };
      }>(`/admissions/applications/${enrollTarget.id}/enroll`, {
        method: "POST",
        token,
        body: JSON.stringify({
          primaryCourseId: enrollCourseId || enrollTarget.courseId,
          batchIds: enrollBatchIds,
          createAdmissionFeeBill: enrollCreateFee,
        }),
      });
      toast.success(
        t.admissions.enrolledToast(
          res.data.student.fullName,
          res.data.student.studentCode
        )
      );
      setEnrollTarget(null);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.admissions.enrollFailed));
    } finally {
      setEnrolling(false);
    }
  }

  async function handleArchiveConfirm() {
    if (!token) return;
    setArchiving(true);
    try {
      if (archiveInq) {
        await apiFetch(`/admissions/inquiries/${archiveInq.id}`, {
          method: "DELETE",
          token,
        });
        toast.success(t.admissions.enquiryArchivedToast);
        setArchiveInq(null);
      } else if (archiveApp) {
        await apiFetch(`/admissions/applications/${archiveApp.id}`, {
          method: "DELETE",
          token,
        });
        toast.success(t.admissions.applicationArchivedToast);
        setArchiveApp(null);
      }
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.common.archiveFailed));
    } finally {
      setArchiving(false);
    }
  }

  const enquiryColumns: DataTableColumn<AdmissionInquiryItem>[] = [
    {
      key: "applicant",
      header: t.admissions.colApplicant,
      render: (i) => (
        <div>
          <p className="font-medium text-slate-900">{i.applicantName}</p>
          <p className="font-mono text-xs text-slate-500">{i.phone}</p>
        </div>
      ),
    },
    {
      key: "course",
      header: t.admissions.colDesiredCourseSource,
      render: (i) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">
            {i.interestedCourse?.name || t.admissions.undecided}
          </p>
          <p className="text-slate-500">{inquirySourceLabel(i.source)}</p>
        </div>
      ),
    },
    {
      key: "guardian",
      header: t.admissions.colGuardianFollowUp,
      render: (i) => (
        <div className="text-xs text-slate-600 max-w-xs">
          <p className="font-medium text-slate-800">
            {i.guardianName || "—"}{" "}
            {i.guardianPhone ? `• ${i.guardianPhone}` : ""}
          </p>
          <p className="truncate text-slate-500">
            {i.followUpNotes || t.admissions.noNotes}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: t.common.status,
      render: (i) => (
        <div className="space-y-1">
          <StatusBadge status={i.status} />
          {i.applications[0] ? (
            <p className="font-mono text-[11px] text-indigo-600">
              {i.applications[0].applicationRef}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "actions",
      header: t.common.actions,
      className: "text-right",
      render: (i) => (
        <div className="flex justify-end gap-1">
          {i.status !== "ENROLLED" && i.applications.length === 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openConvertModal(i)}
              title={t.admissions.convertToAppTooltip}
            >
              <ArrowRightCircle className="h-3.5 w-3.5 text-indigo-600" />
              {t.admissions.convertBtn}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => openEditInquiry(i)}
            title={t.common.edit}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-rose-600 hover:text-rose-700"
            onClick={() => setArchiveInq(i)}
            title={t.common.archive}
          >
            <Archive className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ];

  const applicationColumns: DataTableColumn<AdmissionApplicationItem>[] = [
    {
      key: "ref",
      header: t.admissions.colReference,
      render: (a) => (
        <div>
          <p className="font-mono text-xs font-semibold text-indigo-700">
            {a.applicationRef}
          </p>
          <p className="text-[11px] text-slate-500">{fmtDate(a.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "applicant",
      header: t.admissions.colApplicantGuardian,
      render: (a) => (
        <div>
          <p className="font-medium text-slate-900">{a.applicantName}</p>
          <p className="text-xs text-slate-500">
            {a.phone} • {t.admissions.guardianInline(a.guardianName)}
          </p>
        </div>
      ),
    },
    {
      key: "course",
      header: t.admissions.colCourseBatch,
      render: (a) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{a.course.name}</p>
          <p className="text-slate-500">
            {a.preferredBatch
              ? a.preferredBatch.name
              : t.admissions.noPreferredBatch}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: t.common.status,
      render: (a) => (
        <div className="space-y-1">
          <StatusBadge status={a.status} />
          {a.convertedStudent ? (
            <Link
              href={`/students/${a.convertedStudent.id}`}
              className="block font-mono text-[11px] text-emerald-700 hover:underline"
            >
              {a.convertedStudent.studentCode}
            </Link>
          ) : null}
        </div>
      ),
    },
    {
      key: "actions",
      header: t.common.actions,
      className: "text-right",
      render: (a) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setDetailApp(a)}
            title={t.common.details}
          >
            <Eye className="h-3.5 w-3.5" />
          </Button>
          {a.status !== "ADMITTED" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openReviewModal(a)}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              {t.admissions.reviewBtn}
            </Button>
          ) : null}
          {a.status === "APPROVED" ? (
            <Button size="sm" onClick={() => openEnrollModal(a)}>
              <UserCheck className="h-3.5 w-3.5" />
              {t.admissions.enrollBtn}
            </Button>
          ) : null}
          {a.status !== "ADMITTED" ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-rose-600 hover:text-rose-700"
              onClick={() => setArchiveApp(a)}
              title={t.common.archive}
            >
              <Archive className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const appCourseSelected = appForm.watch("courseId");
  const appFormBatches = batches.filter(
    (b) => !appCourseSelected || b.course.id === appCourseSelected
  );
  const convBatches = batches.filter(
    (b) => !convCourseId || b.course.id === convCourseId
  );

  return (
    <RoleGuard allowedRoles={["CENTER_OWNER", "ADMIN_STAFF"]}>
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title={t.admissions.pageTitle}
            description={t.admissions.pageDesc}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={openCreateInquiry}>
                  <Plus className="h-4 w-4" />
                  {t.admissions.addEnquiry}
                </Button>
                <Button onClick={openNewApplication}>
                  <FilePlus2 className="h-4 w-4" />
                  {t.admissions.newApplication}
                </Button>
              </div>
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              title={t.admissions.totalEnquiries}
              value={fmtNumber(overview?.totalEnquiries ?? 0)}
              subtitle={t.admissions.newLeadsSubtitle(
                fmtNumber(overview?.enquiryByStatus?.NEW ?? 0)
              )}
              icon={UserPlus}
              tone="indigo"
            />
            <StatCard
              title={t.admissions.totalApplications}
              value={fmtNumber(overview?.totalApplications ?? 0)}
              subtitle={t.admissions.awaitingReview(
                fmtNumber(overview?.pendingApplications ?? 0)
              )}
              icon={ClipboardCheck}
              tone="amber"
            />
            <StatCard
              title={t.admissions.approvedApplications}
              value={fmtNumber(overview?.approvedApplications ?? 0)}
              subtitle={t.admissions.readyToEnroll}
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title={t.admissions.admittedStudents}
              value={fmtNumber(overview?.successfulAdmissions ?? 0)}
              subtitle={t.admissions.enquiryLinked(
                fmtNumber(overview?.enquiryByStatus?.ENROLLED ?? 0)
              )}
              icon={GraduationCap}
              tone="indigo"
            />
            <StatCard
              title={t.admissions.rejected}
              value={fmtNumber(overview?.rejectedApplications ?? 0)}
              subtitle={t.admissions.declinedAppsSubtitle}
              icon={XCircle}
              tone="rose"
            />
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab("enquiries")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                tab === "enquiries"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.admissions.tabEnquiries(fmtNumber(inquiries.length))}
            </button>
            <button
              type="button"
              onClick={() => setTab("applications")}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                tab === "applications"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t.admissions.tabApplications(fmtNumber(applications.length))}
            </button>
          </div>

          {error ? (
            <ErrorState message={error} onRetry={() => void loadData()} />
          ) : null}

          {tab === "enquiries" ? (
            <DataTable
              data={inquiries}
              columns={enquiryColumns}
              keyExtractor={(i) => i.id}
              isLoading={loading}
              searchPlaceholder={t.admissions.searchEnquiriesPlaceholder}
              searchFilter={(i, q) =>
                i.applicantName.toLowerCase().includes(q) ||
                i.phone.toLowerCase().includes(q) ||
                (i.guardianName ?? "").toLowerCase().includes(q)
              }
              toolbarExtra={
                <>
                  <select
                    value={inqStatusFilter}
                    onChange={(e) => setInqStatusFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allStatuses}</option>
                    {INQ_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={inqSourceFilter}
                    onChange={(e) => setInqSourceFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allSources}</option>
                    {INQ_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {inquirySourceLabel(s)}
                      </option>
                    ))}
                  </select>
                </>
              }
              emptyTitle={t.admissions.emptyEnquiriesTitle}
              emptyDescription={t.admissions.emptyEnquiriesDesc}
            />
          ) : (
            <DataTable
              data={applications}
              columns={applicationColumns}
              keyExtractor={(a) => a.id}
              isLoading={loading}
              searchPlaceholder={t.admissions.searchAppsPlaceholder}
              searchFilter={(a, q) =>
                a.applicationRef.toLowerCase().includes(q) ||
                a.applicantName.toLowerCase().includes(q) ||
                a.phone.toLowerCase().includes(q) ||
                a.guardianName.toLowerCase().includes(q)
              }
              toolbarExtra={
                <>
                  <select
                    value={appStatusFilter}
                    onChange={(e) => setAppStatusFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allStatuses}</option>
                    {APP_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))}
                  </select>
                  <select
                    value={appCourseFilter}
                    onChange={(e) => setAppCourseFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allCourses}</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </>
              }
              emptyTitle={t.admissions.emptyAppsTitle}
              emptyDescription={t.admissions.emptyAppsDesc}
            />
          )}
        </div>

        {/* Add / Edit Enquiry Dialog */}
        <Dialog open={inqModalOpen} onOpenChange={setInqModalOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingInq
                  ? t.admissions.editEnquiryTitle
                  : t.admissions.addEnquiryTitle}
              </DialogTitle>
              <DialogDescription>
                {t.admissions.enquiryModalDesc}
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={inqForm.handleSubmit(onSubmitInquiry)}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.applicantName}
                  </label>
                  <Input {...inqForm.register("applicantName")} />
                  {inqForm.formState.errors.applicantName ? (
                    <p className="text-xs text-rose-600">
                      {inqForm.formState.errors.applicantName.message}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.applicantPhone}
                  </label>
                  <Input {...inqForm.register("phone")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.guardianName}
                  </label>
                  <Input {...inqForm.register("guardianName")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.guardianPhone}
                  </label>
                  <Input {...inqForm.register("guardianPhone")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.desiredCourse}
                  </label>
                  <select
                    {...inqForm.register("interestedCourseId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="">{t.admissions.undecided}</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.sourceLabel}
                  </label>
                  <select
                    {...inqForm.register("source")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    {INQ_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {inquirySourceLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.leadStatus}
                  </label>
                  <select
                    {...inqForm.register("status")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    {INQ_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.email}
                  </label>
                  <Input type="email" {...inqForm.register("email")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.nextFollowUpLabel}
                  </label>
                  <Input
                    type="date"
                    {...inqForm.register("nextFollowUpDate")}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.admissions.followUpNotes}
                </label>
                <Input
                  {...inqForm.register("followUpNotes")}
                  placeholder={t.admissions.followUpPlaceholder}
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setInqModalOpen(false)}
                >
                  {t.common.cancel}
                </Button>
                <Button
                  type="submit"
                  disabled={inqForm.formState.isSubmitting}
                >
                  {inqForm.formState.isSubmitting
                    ? t.common.saving
                    : editingInq
                      ? t.admissions.saveEnquiry
                      : t.admissions.createEnquiry}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Convert Enquiry to Application Dialog */}
        <Dialog
          open={convertTarget !== null}
          onOpenChange={(o) => {
            if (!o) setConvertTarget(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.admissions.convertTitle}</DialogTitle>
              <DialogDescription>
                {convertTarget
                  ? t.admissions.convertDesc(convertTarget.applicantName)
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.admissions.targetCourse}
                </label>
                <select
                  value={convCourseId}
                  onChange={(e) => {
                    setConvCourseId(e.target.value);
                    setConvBatchId("");
                  }}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="">{t.common.selectOption}</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.admissions.preferredBatchOptional}
                </label>
                <select
                  value={convBatchId}
                  onChange={(e) => setConvBatchId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="">{t.admissions.noSpecificBatch}</option>
                  {convBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} (
                      {t.admissions.seatsUsedBadge(
                        fmtNumber(b._count.studentBatches),
                        fmtNumber(b.maxCapacity)
                      )}
                      )
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.guardianName}
                  </label>
                  <Input
                    value={convGuardianName}
                    onChange={(e) => setConvGuardianName(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.guardianPhone}
                  </label>
                  <Input
                    value={convGuardianPhone}
                    onChange={(e) => setConvGuardianPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.guardianRelation}
                  </label>
                  <Input
                    value={convGuardianRel}
                    onChange={(e) => setConvGuardianRel(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConvertTarget(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={converting}
                onClick={() => void handleConvertEnquiry()}
              >
                {converting
                  ? t.admissions.convertingBtn
                  : t.admissions.createApplicationBtn}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Direct New Application Dialog */}
        <Dialog open={appModalOpen} onOpenChange={setAppModalOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t.admissions.applicationModalTitle}</DialogTitle>
              <DialogDescription>
                {t.admissions.applicationModalDesc}
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={appForm.handleSubmit(onSubmitApplication)}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.applicantName}
                  </label>
                  <Input {...appForm.register("applicantName")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.applicantPhone}
                  </label>
                  <Input {...appForm.register("phone")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.guardianName}
                  </label>
                  <Input {...appForm.register("guardianName")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.guardianPhone}
                  </label>
                  <Input {...appForm.register("guardianPhone")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.guardianRelation}
                  </label>
                  <Input {...appForm.register("guardianRelation")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.targetCourse}
                  </label>
                  <select
                    {...appForm.register("courseId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="">{t.common.selectOption}</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.preferredBatchOptional}
                  </label>
                  <select
                    {...appForm.register("preferredBatchId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="">{t.admissions.noSpecificBatch}</option>
                    {appFormBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.email}
                  </label>
                  <Input type="email" {...appForm.register("email")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.genderLabel}
                  </label>
                  <select
                    {...appForm.register("gender")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="MALE">{genderLabel("MALE")}</option>
                    <option value="FEMALE">{genderLabel("FEMALE")}</option>
                    <option value="OTHER">{genderLabel("OTHER")}</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.admissions.addressLabel}
                </label>
                <Input {...appForm.register("address")} />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAppModalOpen(false)}
                >
                  {t.common.cancel}
                </Button>
                <Button
                  type="submit"
                  disabled={appForm.formState.isSubmitting}
                >
                  {appForm.formState.isSubmitting
                    ? t.admissions.submittingBtn
                    : t.admissions.submitApplication}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Application Detail Dialog */}
        <Dialog
          open={detailApp !== null}
          onOpenChange={(o) => {
            if (!o) setDetailApp(null);
          }}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {t.admissions.appDetailsTitle(detailApp?.applicationRef ?? "")}
              </DialogTitle>
              <DialogDescription>
                {detailApp?.applicantName} • {detailApp?.course.name}
              </DialogDescription>
            </DialogHeader>
            {detailApp ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="text-slate-600">
                    {t.admissions.currentStatusLabel}
                  </span>
                  <StatusBadge status={detailApp.status} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-slate-500">
                      {t.admissions.applicantPhone}
                    </p>
                    <p className="font-medium text-slate-900">
                      {detailApp.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">
                      {t.admissions.guardianName}
                    </p>
                    <p className="font-medium text-slate-900">
                      {detailApp.guardianName} ({detailApp.guardianPhone})
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">
                      {t.admissions.courseFeeStructure}
                    </p>
                    <p className="font-medium text-slate-900">
                      {t.admissions.admissionMonthlyFeeLine(
                        fmtCurrency(detailApp.course.admissionFee),
                        fmtCurrency(detailApp.course.monthlyFee)
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t.admissions.reviewedBy}</p>
                    <p className="font-medium text-slate-900">
                      {detailApp.reviewedBy?.name ||
                        t.admissions.pendingReview}
                    </p>
                  </div>
                </div>
                <div className="space-y-1 rounded-lg border border-slate-200 p-3">
                  <p className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    {t.admissions.approvalTimeline}
                  </p>
                  <p className="text-slate-600">
                    {t.admissions.submittedLabel(
                      fmtDateTime(detailApp.createdAt)
                    )}
                  </p>
                  {detailApp.reviewedAt ? (
                    <p className="text-slate-600">
                      {t.admissions.reviewedLabel(
                        fmtDateTime(detailApp.reviewedAt)
                      )}
                    </p>
                  ) : null}
                  {detailApp.approvedAt ? (
                    <p className="text-emerald-700">
                      {t.admissions.approvedAtLabel(
                        fmtDateTime(detailApp.approvedAt)
                      )}
                    </p>
                  ) : null}
                  {detailApp.rejectedAt ? (
                    <p className="text-rose-700">
                      {t.admissions.rejectedAtLabel(
                        fmtDateTime(detailApp.rejectedAt)
                      )}
                    </p>
                  ) : null}
                  {detailApp.admittedAt ? (
                    <p className="text-emerald-800 font-medium">
                      {t.admissions.admittedAtLabel(
                        fmtDateTime(detailApp.admittedAt)
                      )}{" "}
                      ({detailApp.convertedStudent?.studentCode})
                    </p>
                  ) : null}
                  {detailApp.decisionNotes ? (
                    <p className="pt-1 text-slate-600">
                      <strong>{t.admissions.reviewNotes}:</strong>{" "}
                      {detailApp.decisionNotes}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
            <DialogFooter>
              <Button variant="outline" onClick={() => setDetailApp(null)}>
                {t.common.close}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Review / Approval Decision Dialog */}
        <Dialog
          open={reviewTarget !== null}
          onOpenChange={(o) => {
            if (!o) setReviewTarget(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.admissions.reviewTitle}</DialogTitle>
              <DialogDescription>
                {reviewTarget
                  ? `${reviewTarget.applicationRef} — ${reviewTarget.applicantName} (${reviewTarget.course.name})`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.admissions.decisionLabel}
                </label>
                <select
                  value={reviewDecision}
                  onChange={(e) =>
                    setReviewDecision(
                      e.target.value as "UNDER_REVIEW" | "APPROVED" | "REJECTED"
                    )
                  }
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="UNDER_REVIEW">
                    {statusLabel("UNDER_REVIEW")}
                  </option>
                  <option value="APPROVED">{t.admissions.approveOption}</option>
                  <option value="REJECTED">{t.admissions.rejectOption}</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.admissions.reviewNotes}
                </label>
                <Input
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder={t.admissions.reviewNotesPlaceholder}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setReviewTarget(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={reviewing}
                onClick={() => void handleReviewSubmit()}
              >
                {reviewing ? t.common.saving : t.admissions.saveDecision}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Enroll Approved Applicant as Student Dialog */}
        <Dialog
          open={enrollTarget !== null}
          onOpenChange={(o) => {
            if (!o) setEnrollTarget(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.admissions.enrollTitle}</DialogTitle>
              <DialogDescription>
                {enrollTarget
                  ? t.admissions.enrollDesc(
                      enrollTarget.applicantName,
                      enrollTarget.applicationRef
                    )
                  : ""}
              </DialogDescription>
            </DialogHeader>
            {enrollTarget ? (
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.primaryCourse}
                  </label>
                  <select
                    value={enrollCourseId}
                    onChange={(e) => setEnrollCourseId(e.target.value)}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    {t.admissions.assignBatchesLabel}
                  </label>
                  <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-3">
                    {batches.map((b) => (
                      <label
                        key={b.id}
                        className="flex items-center justify-between text-xs cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={enrollBatchIds.includes(b.id)}
                            onChange={() =>
                              setEnrollBatchIds((prev) =>
                                prev.includes(b.id)
                                  ? prev.filter((id) => id !== b.id)
                                  : [...prev, b.id]
                              )
                            }
                            className="h-3.5 w-3.5"
                          />
                          <span className="font-medium text-slate-800">
                            {b.name}
                          </span>
                        </span>
                        <Badge variant="outline">
                          {t.admissions.seatsUsedBadge(
                            fmtNumber(b._count.studentBatches),
                            fmtNumber(b.maxCapacity)
                          )}
                        </Badge>
                      </label>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enrollCreateFee}
                    onChange={(e) => setEnrollCreateFee(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5"
                  />
                  <span>
                    <strong className="block text-slate-900">
                      {t.admissions.createFeeBillLabel}
                    </strong>
                    <span className="text-slate-500">
                      {t.admissions.feeBillHelper(
                        fmtCurrency(
                          (courses.find((c) => c.id === enrollCourseId)
                            ?.admissionFee ??
                            enrollTarget.course.admissionFee) +
                            (courses.find((c) => c.id === enrollCourseId)
                              ?.monthlyFee ?? enrollTarget.course.monthlyFee)
                        )
                      )}
                    </span>
                  </span>
                </label>
              </div>
            ) : null}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEnrollTarget(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={enrolling}
                onClick={() => void handleEnrollSubmit()}
              >
                {enrolling
                  ? t.admissions.enrollingBtn
                  : t.admissions.confirmEnrollment}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={archiveInq !== null || archiveApp !== null}
          onOpenChange={(o) => {
            if (!o) {
              setArchiveInq(null);
              setArchiveApp(null);
            }
          }}
          title={
            archiveInq
              ? t.admissions.archiveEnquiryTitle
              : t.admissions.archiveAppTitle
          }
          description={
            archiveInq
              ? t.admissions.archiveEnquiryDesc(archiveInq.applicantName)
              : t.admissions.archiveAppDesc(archiveApp?.applicationRef ?? "")
          }
          confirmLabel={t.common.archive}
          variant="destructive"
          isPending={archiving}
          onConfirm={handleArchiveConfirm}
        />
      </AppShell>
    </RoleGuard>
  );
}
