"use client";

import { useCallback, useEffect, useState } from "react";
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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/formatters";
import type {
  AdmissionApplicationItem,
  AdmissionInquiryItem,
  AdmissionOverview,
  BatchItem,
  CourseItem,
} from "@/types/phase4";

const inquirySchema = z.object({
  applicantName: z.string().trim().min(2, "Applicant name is required").max(120),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.union([z.literal(""), z.string().trim().email("Invalid email")]).optional(),
  guardianName: z.string().trim().max(120).optional(),
  guardianPhone: z.string().trim().max(30).optional(),
  interestedCourseId: z.string().optional(),
  source: z.enum(["WEBSITE", "WALK_IN", "PHONE", "FACEBOOK", "REFERRAL"]),
  status: z.enum(["NEW", "CONTACTED", "INTERESTED", "ENROLLED", "NOT_INTERESTED"]),
  followUpNotes: z.string().trim().max(1000).optional(),
  nextFollowUpDate: z.string().optional(),
});

type InquiryFormValues = z.infer<typeof inquirySchema>;

const applicationSchema = z.object({
  applicantName: z.string().trim().min(2, "Applicant name is required").max(120),
  phone: z.string().trim().min(6, "Phone is required").max(30),
  email: z.union([z.literal(""), z.string().trim().email("Invalid email")]).optional(),
  address: z.string().trim().max(255).optional(),
  gender: z.string().optional(),
  guardianName: z.string().trim().min(2, "Guardian name is required").max(120),
  guardianPhone: z.string().trim().min(6, "Guardian phone is required").max(30),
  guardianRelation: z.string().trim().min(2).max(50),
  courseId: z.string().min(1, "Select course"),
  preferredBatchId: z.string().optional(),
  decisionNotes: z.string().trim().max(500).optional(),
});

type ApplicationFormValues = z.infer<typeof applicationSchema>;

export default function AdmissionsPage() {
  const { user, token } = useAuth();
  const allowed =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";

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
  const [editingInq, setEditingInq] = useState<AdmissionInquiryItem | null>(null);
  const [archiveInq, setArchiveInq] = useState<AdmissionInquiryItem | null>(null);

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
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load admissions data"
      );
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
        toast.success("Admission enquiry updated");
      } else {
        await apiFetch("/admissions/inquiries", {
          method: "POST",
          token,
          body: JSON.stringify(payload),
        });
        toast.success("Admission enquiry created");
      }
      setInqModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to save enquiry"
      );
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
    if (!convCourseId) {
      toast.error("Select a course");
      return;
    }
    if (convGuardianName.trim().length < 2 || convGuardianPhone.trim().length < 6) {
      toast.error("Guardian name and phone are required");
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
      toast.success(
        `Application ${res.data.applicationRef} created from enquiry`
      );
      setConvertTarget(null);
      setTab("applications");
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to convert enquiry"
      );
    } finally {
      setConverting(false);
    }
  }

  function openNewApplication() {
    const firstCourse = courses[0]?.id ?? "";
    const firstBatch = batches.find((b) => b.course.id === firstCourse)?.id ?? "";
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
      toast.success(`Application ${res.data.applicationRef} submitted`);
      setAppModalOpen(false);
      setTab("applications");
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to create application"
      );
    }
  }

  function openReviewModal(app: AdmissionApplicationItem) {
    setReviewTarget(app);
    setReviewDecision(app.status === "PENDING" ? "APPROVED" : "APPROVED");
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
      toast.success(`Application marked ${reviewDecision.replace("_", " ")}`);
      setReviewTarget(null);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update decision"
      );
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
        `Enrolled ${res.data.student.fullName} (${res.data.student.studentCode})`
      );
      setEnrollTarget(null);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Enrollment failed"
      );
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
        toast.success("Enquiry archived");
        setArchiveInq(null);
      } else if (archiveApp) {
        await apiFetch(`/admissions/applications/${archiveApp.id}`, {
          method: "DELETE",
          token,
        });
        toast.success("Application archived");
        setArchiveApp(null);
      }
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Archive failed"
      );
    } finally {
      setArchiving(false);
    }
  }

  const enquiryColumns: DataTableColumn<AdmissionInquiryItem>[] = [
    {
      key: "applicant",
      header: "Applicant",
      render: (i) => (
        <div>
          <p className="font-medium text-slate-900">{i.applicantName}</p>
          <p className="font-mono text-xs text-slate-500">{i.phone}</p>
        </div>
      ),
    },
    {
      key: "course",
      header: "Desired Course / Source",
      render: (i) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">
            {i.interestedCourse?.name || "Undecided"}
          </p>
          <p className="text-slate-500">{i.source.replace("_", " ")}</p>
        </div>
      ),
    },
    {
      key: "guardian",
      header: "Guardian & Follow-Up",
      render: (i) => (
        <div className="text-xs text-slate-600 max-w-xs">
          <p className="font-medium text-slate-800">
            {i.guardianName || "—"} {i.guardianPhone ? `• ${i.guardianPhone}` : ""}
          </p>
          <p className="truncate text-slate-500">
            {i.followUpNotes || "No notes"}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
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
      header: "Actions",
      className: "text-right",
      render: (i) => (
        <div className="flex justify-end gap-1">
          {i.status !== "ENROLLED" && i.applications.length === 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openConvertModal(i)}
              title="Convert to Application"
            >
              <ArrowRightCircle className="h-3.5 w-3.5 text-indigo-600" />
              Apply
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => openEditInquiry(i)}
            title="Edit enquiry"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-rose-600 hover:text-rose-700"
            onClick={() => setArchiveInq(i)}
            title="Archive enquiry"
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
      header: "Reference",
      render: (a) => (
        <div>
          <p className="font-mono text-xs font-semibold text-indigo-700">
            {a.applicationRef}
          </p>
          <p className="text-[11px] text-slate-500">{formatDate(a.createdAt)}</p>
        </div>
      ),
    },
    {
      key: "applicant",
      header: "Applicant & Guardian",
      render: (a) => (
        <div>
          <p className="font-medium text-slate-900">{a.applicantName}</p>
          <p className="text-xs text-slate-500">
            {a.phone} • Guardian: {a.guardianName}
          </p>
        </div>
      ),
    },
    {
      key: "course",
      header: "Course & Batch",
      render: (a) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{a.course.name}</p>
          <p className="text-slate-500">
            {a.preferredBatch ? a.preferredBatch.name : "Batch unassigned"}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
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
      header: "Actions",
      className: "text-right",
      render: (a) => (
        <div className="flex justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setDetailApp(a)}
            title="View details"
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
              Review
            </Button>
          ) : null}
          {a.status === "APPROVED" ? (
            <Button size="sm" onClick={() => openEnrollModal(a)}>
              <UserCheck className="h-3.5 w-3.5" />
              Enroll
            </Button>
          ) : null}
          {a.status !== "ADMITTED" ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-rose-600 hover:text-rose-700"
              onClick={() => setArchiveApp(a)}
              title="Archive application"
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
            title="Admission Management"
            description="Track walk-in and online enquiries, review formal admission applications, and enroll approved students."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" onClick={openCreateInquiry}>
                  <Plus className="h-4 w-4" />
                  Add Enquiry
                </Button>
                <Button onClick={openNewApplication}>
                  <FilePlus2 className="h-4 w-4" />
                  New Application
                </Button>
              </div>
            }
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              title="Total Enquiries"
              value={overview?.totalEnquiries ?? 0}
              subtitle={`${overview?.enquiryByStatus?.NEW ?? 0} new leads`}
              icon={UserPlus}
              tone="indigo"
            />
            <StatCard
              title="Applications"
              value={overview?.totalApplications ?? 0}
              subtitle={`${overview?.pendingApplications ?? 0} awaiting review`}
              icon={ClipboardCheck}
              tone="amber"
            />
            <StatCard
              title="Approved"
              value={overview?.approvedApplications ?? 0}
              subtitle="Ready to enroll"
              icon={CheckCircle2}
              tone="emerald"
            />
            <StatCard
              title="Successful Admissions"
              value={overview?.successfulAdmissions ?? 0}
              subtitle={`${overview?.enquiryByStatus?.ENROLLED ?? 0} enquiry-linked`}
              icon={GraduationCap}
              tone="indigo"
            />
            <StatCard
              title="Rejected"
              value={overview?.rejectedApplications ?? 0}
              subtitle="Declined applications"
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
              Enquiries ({inquiries.length})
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
              Applications & Approval ({applications.length})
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
              searchPlaceholder="Search applicant, phone, or guardian..."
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
                    <option value="ALL">All Statuses</option>
                    <option value="NEW">New</option>
                    <option value="CONTACTED">Contacted</option>
                    <option value="INTERESTED">Interested</option>
                    <option value="ENROLLED">Enrolled</option>
                    <option value="NOT_INTERESTED">Not Interested</option>
                  </select>
                  <select
                    value={inqSourceFilter}
                    onChange={(e) => setInqSourceFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">All Sources</option>
                    <option value="WALK_IN">Walk-In</option>
                    <option value="WEBSITE">Website</option>
                    <option value="PHONE">Phone</option>
                    <option value="FACEBOOK">Facebook</option>
                    <option value="REFERRAL">Referral</option>
                  </select>
                </>
              }
              emptyTitle="No admission enquiries match"
              emptyDescription="Create a new admission enquiry or clear active filters."
            />
          ) : (
            <DataTable
              data={applications}
              columns={applicationColumns}
              keyExtractor={(a) => a.id}
              isLoading={loading}
              searchPlaceholder="Search ref (ADM-...), name, or phone..."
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
                    <option value="ALL">All Statuses</option>
                    <option value="PENDING">Pending</option>
                    <option value="UNDER_REVIEW">Under Review</option>
                    <option value="APPROVED">Approved</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="ADMITTED">Admitted</option>
                  </select>
                  <select
                    value={appCourseFilter}
                    onChange={(e) => setAppCourseFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">All Courses</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </>
              }
              emptyTitle="No admission applications yet"
              emptyDescription="Convert an enquiry or submit a new admission application to begin reviewing candidates."
            />
          )}
        </div>

        {/* Add / Edit Enquiry Dialog */}
        <Dialog open={inqModalOpen} onOpenChange={setInqModalOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingInq ? "Edit Admission Enquiry" : "New Admission Enquiry"}
              </DialogTitle>
              <DialogDescription>
                Capture prospective student and guardian contact details for follow-up.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={inqForm.handleSubmit(onSubmitInquiry)}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Applicant Name *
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
                    Phone *
                  </label>
                  <Input {...inqForm.register("phone")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Guardian Name
                  </label>
                  <Input {...inqForm.register("guardianName")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Guardian Phone
                  </label>
                  <Input {...inqForm.register("guardianPhone")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Desired Course
                  </label>
                  <select
                    {...inqForm.register("interestedCourseId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="">Undecided</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Source
                  </label>
                  <select
                    {...inqForm.register("source")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="WALK_IN">Walk-In</option>
                    <option value="WEBSITE">Website</option>
                    <option value="PHONE">Phone</option>
                    <option value="FACEBOOK">Facebook</option>
                    <option value="REFERRAL">Referral</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Status
                  </label>
                  <select
                    {...inqForm.register("status")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="NEW">New</option>
                    <option value="CONTACTED">Contacted</option>
                    <option value="INTERESTED">Interested</option>
                    <option value="NOT_INTERESTED">Not Interested</option>
                    <option value="ENROLLED">Enrolled</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Email
                  </label>
                  <Input type="email" {...inqForm.register("email")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Next Follow-Up Date
                  </label>
                  <Input type="date" {...inqForm.register("nextFollowUpDate")} />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Follow-Up Notes
                </label>
                <Input {...inqForm.register("followUpNotes")} />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setInqModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={inqForm.formState.isSubmitting}>
                  {inqForm.formState.isSubmitting
                    ? "Saving..."
                    : editingInq
                      ? "Save Enquiry"
                      : "Create Enquiry"}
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
              <DialogTitle>Convert Enquiry to Application</DialogTitle>
              <DialogDescription>
                {convertTarget
                  ? `Creates a tracked admission application with an auto-generated ADM reference for ${convertTarget.applicantName}.`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Target Course *
                </label>
                <select
                  value={convCourseId}
                  onChange={(e) => {
                    setConvCourseId(e.target.value);
                    setConvBatchId("");
                  }}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="">Select course...</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Preferred Batch (Optional)
                </label>
                <select
                  value={convBatchId}
                  onChange={(e) => setConvBatchId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                >
                  <option value="">Assign later</option>
                  {convBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b._count.studentBatches}/{b.maxCapacity})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-xs font-medium text-slate-700">
                    Guardian Name *
                  </label>
                  <Input
                    value={convGuardianName}
                    onChange={(e) => setConvGuardianName(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-xs font-medium text-slate-700">
                    Guardian Phone *
                  </label>
                  <Input
                    value={convGuardianPhone}
                    onChange={(e) => setConvGuardianPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-xs font-medium text-slate-700">
                    Relation *
                  </label>
                  <Input
                    value={convGuardianRel}
                    onChange={(e) => setConvGuardianRel(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setConvertTarget(null)}
              >
                Cancel
              </Button>
              <Button
                disabled={converting}
                onClick={() => void handleConvertEnquiry()}
              >
                {converting ? "Converting..." : "Create Application"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Direct New Application Dialog */}
        <Dialog open={appModalOpen} onOpenChange={setAppModalOpen}>
          <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Submit Admission Application</DialogTitle>
              <DialogDescription>
                Generates a unique application reference for review and approval.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={appForm.handleSubmit(onSubmitApplication)}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Applicant Name *
                  </label>
                  <Input {...appForm.register("applicantName")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Phone *
                  </label>
                  <Input {...appForm.register("phone")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Guardian Name *
                  </label>
                  <Input {...appForm.register("guardianName")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Guardian Phone *
                  </label>
                  <Input {...appForm.register("guardianPhone")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Relation *
                  </label>
                  <Input {...appForm.register("guardianRelation")} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Course *
                  </label>
                  <select
                    {...appForm.register("courseId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="">Select course...</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Preferred Batch
                  </label>
                  <select
                    {...appForm.register("preferredBatchId")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="">Assign later</option>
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
                    Email
                  </label>
                  <Input type="email" {...appForm.register("email")} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Gender
                  </label>
                  <select
                    {...appForm.register("gender")}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                  >
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Address
                </label>
                <Input {...appForm.register("address")} />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAppModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={appForm.formState.isSubmitting}>
                  {appForm.formState.isSubmitting
                    ? "Submitting..."
                    : "Submit Application"}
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
                Application {detailApp?.applicationRef}
              </DialogTitle>
              <DialogDescription>
                {detailApp?.applicantName} • {detailApp?.course.name}
              </DialogDescription>
            </DialogHeader>
            {detailApp ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="text-slate-600">Current Status</span>
                  <StatusBadge status={detailApp.status} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-slate-500">Applicant Phone</p>
                    <p className="font-medium text-slate-900">{detailApp.phone}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Guardian</p>
                    <p className="font-medium text-slate-900">
                      {detailApp.guardianName} ({detailApp.guardianPhone})
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Course Fee Structure</p>
                    <p className="font-medium text-slate-900">
                      Adm {formatCurrency(detailApp.course.admissionFee)} +{" "}
                      {formatCurrency(detailApp.course.monthlyFee)}/mo
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Reviewed By</p>
                    <p className="font-medium text-slate-900">
                      {detailApp.reviewedBy?.name || "Pending review"}
                    </p>
                  </div>
                </div>
                <div className="space-y-1 rounded-lg border border-slate-200 p-3">
                  <p className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-indigo-600" />
                    Approval Timeline
                  </p>
                  <p className="text-slate-600">
                    Applied: {formatDateTime(detailApp.createdAt)}
                  </p>
                  {detailApp.reviewedAt ? (
                    <p className="text-slate-600">
                      Reviewed: {formatDateTime(detailApp.reviewedAt)}
                    </p>
                  ) : null}
                  {detailApp.approvedAt ? (
                    <p className="text-emerald-700">
                      Approved: {formatDateTime(detailApp.approvedAt)}
                    </p>
                  ) : null}
                  {detailApp.rejectedAt ? (
                    <p className="text-rose-700">
                      Rejected: {formatDateTime(detailApp.rejectedAt)}
                    </p>
                  ) : null}
                  {detailApp.admittedAt ? (
                    <p className="text-emerald-800 font-medium">
                      Admitted: {formatDateTime(detailApp.admittedAt)} (
                      {detailApp.convertedStudent?.studentCode})
                    </p>
                  ) : null}
                  {detailApp.decisionNotes ? (
                    <p className="pt-1 text-slate-600">
                      <strong>Notes:</strong> {detailApp.decisionNotes}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
            <DialogFooter>
              <Button variant="outline" onClick={() => setDetailApp(null)}>
                Close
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
              <DialogTitle>Review Application</DialogTitle>
              <DialogDescription>
                {reviewTarget
                  ? `${reviewTarget.applicationRef} — ${reviewTarget.applicantName} (${reviewTarget.course.name})`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Decision *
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
                  <option value="UNDER_REVIEW">Under Review</option>
                  <option value="APPROVED">Approve Application</option>
                  <option value="REJECTED">Reject Application</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Decision Notes
                </label>
                <Input
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Optional verification or rejection notes"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setReviewTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={reviewing}
                onClick={() => void handleReviewSubmit()}
              >
                {reviewing ? "Saving..." : "Save Decision"}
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
              <DialogTitle>Enroll Approved Applicant</DialogTitle>
              <DialogDescription>
                {enrollTarget
                  ? `Creates a Student record for ${enrollTarget.applicantName} (${enrollTarget.applicationRef}) and assigns batch enrollment.`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            {enrollTarget ? (
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Primary Course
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
                    Assign Batch(es)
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
                          {b._count.studentBatches}/{b.maxCapacity}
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
                      Generate Initial Admission + Monthly Fee Bill
                    </strong>
                    <span className="text-slate-500">
                      Creates an UNPAID FeeRecord (
                      {formatCurrency(
                        (courses.find((c) => c.id === enrollCourseId)
                          ?.admissionFee ?? enrollTarget.course.admissionFee) +
                          (courses.find((c) => c.id === enrollCourseId)
                            ?.monthlyFee ?? enrollTarget.course.monthlyFee)
                      )}
                      ) in the Fee Ledger.
                    </span>
                  </span>
                </label>
              </div>
            ) : null}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEnrollTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={enrolling}
                onClick={() => void handleEnrollSubmit()}
              >
                {enrolling ? "Enrolling..." : "Confirm Enrollment"}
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
          title={archiveInq ? "Archive Enquiry?" : "Archive Application?"}
          description={
            archiveInq
              ? `Archive admission enquiry for ${archiveInq.applicantName}?`
              : `Archive admission application ${archiveApp?.applicationRef}?`
          }
          confirmLabel="Archive"
          variant="destructive"
          isPending={archiving}
          onConfirm={handleArchiveConfirm}
        />
      </AppShell>
    </RoleGuard>
  );
}
