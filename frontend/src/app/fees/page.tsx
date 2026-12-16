"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  Banknote,
  CalendarPlus,
  CreditCard,
  Printer,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Wallet,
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
import type { CourseItem, FeePaymentItem, FeeRecordItem } from "@/types/phase4";

interface FeeSummaryData {
  totals: {
    totalBilled: number;
    totalCollected: number;
    totalDue: number;
  };
  byMethod: Array<{ method: string; netCollected: number }>;
  byMonth: Array<{
    year: number;
    month: number;
    billed: number;
    collected: number;
    due: number;
  }>;
}

interface ReceiptData {
  id: string;
  receiptNumber: string;
  entryType: string;
  direction: string;
  amount: number;
  paymentMethod: string;
  transactionRef: string | null;
  paidAt: string;
  notes: string | null;
  tenant: {
    name: string;
    address: string | null;
    phone: string | null;
    email: string | null;
  };
  student: {
    studentCode: string;
    fullName: string;
    phone: string;
    guardianName: string;
    guardianPhone: string;
  };
  feeRecord: {
    billingMonth: number;
    billingYear: number;
    amountDue: number;
    discountAmount: number;
    amountPaid: number;
    status: string;
    course: { name: string; code: string };
  };
  recordedBy: { name: string } | null;
}

const YEAR_OPTIONS = [2025, 2026, 2027, 2028] as const;

export default function FeesPage() {
  const { user, token } = useAuth();
  const {
    t,
    fmtCurrency,
    fmtNumber,
    fmtDate,
    fmtDateTime,
    fmtMonthYear,
    statusLabel,
    paymentMethodLabel,
    ledgerTypeLabel,
    ledgerDirectionLabel,
    apiErrorMessage,
  } = useLanguage();
  const isStaff =
    user?.role === "CENTER_OWNER" || user?.role === "ADMIN_STAFF";
  const isOwner = user?.role === "CENTER_OWNER";

  const [tab, setTab] = useState<"ledger" | "payments" | "reports">("ledger");

  const [records, setRecords] = useState<FeeRecordItem[]>([]);
  const [payments, setPayments] = useState<FeePaymentItem[]>([]);
  const [summary, setSummary] = useState<FeeSummaryData | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);

  const [courseFilter, setCourseFilter] = useState<string>("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [yearFilter, setYearFilter] = useState<string>("2026");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [methodFilter, setMethodFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);

  // Modals
  const [generateOpen, setGenerateOpen] = useState(false);
  const [genMonth, setGenMonth] = useState(12);
  const [genYear, setGenYear] = useState(2026);
  const [genCourseId, setGenCourseId] = useState("");
  const [generating, setGenerating] = useState(false);

  const [payTarget, setPayTarget] = useState<FeeRecordItem | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<
    "CASH" | "BKASH" | "NAGAD" | "BANK_TRANSFER"
  >("CASH");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payIdemKey, setPayIdemKey] = useState("");
  const [paying, setPaying] = useState(false);

  const [discountTarget, setDiscountTarget] = useState<FeeRecordItem | null>(
    null
  );
  const [discountVal, setDiscountVal] = useState("0");
  const [discountNotes, setDiscountNotes] = useState("");
  const [savingDiscount, setSavingDiscount] = useState(false);

  const [adjustTarget, setAdjustTarget] = useState<FeeRecordItem | null>(null);
  const [adjDirection, setAdjDirection] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [adjAmount, setAdjAmount] = useState("");
  const [adjReason, setAdjReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  const [reverseTarget, setReverseTarget] = useState<FeePaymentItem | null>(
    null
  );
  const [revAmount, setRevAmount] = useState("");
  const [revReason, setRevReason] = useState("");
  const [reversing, setReversing] = useState(false);

  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const loadData = useCallback(async () => {
    if (
      !token ||
      !user ||
      !["CENTER_OWNER", "ADMIN_STAFF", "STUDENT", "GUARDIAN"].includes(
        user.role
      )
    )
      return;
    setLoading(true);
    setError(null);
    try {
      const feeParams = new URLSearchParams({ limit: "200" });
      if (courseFilter !== "ALL") feeParams.set("courseId", courseFilter);
      if (monthFilter !== "ALL") feeParams.set("billingMonth", monthFilter);
      if (yearFilter !== "ALL") feeParams.set("billingYear", yearFilter);
      if (statusFilter !== "ALL") feeParams.set("status", statusFilter);
      if (search.trim()) feeParams.set("search", search.trim());

      const payParams = new URLSearchParams({ limit: "200" });
      if (methodFilter !== "ALL") payParams.set("paymentMethod", methodFilter);
      if (search.trim()) payParams.set("search", search.trim());

      const [fRes, pRes, sRes, cRes] = await Promise.all([
        apiFetch<FeeRecordItem[]>(`/fees?${feeParams.toString()}`, { token }),
        apiFetch<FeePaymentItem[]>(`/fees/payments?${payParams.toString()}`, {
          token,
        }),
        isStaff
          ? apiFetch<FeeSummaryData>("/fees/summary", { token })
          : Promise.resolve({ data: null as FeeSummaryData | null }),
        isStaff
          ? apiFetch<CourseItem[]>("/courses?limit=100", { token })
          : Promise.resolve({ data: [] as CourseItem[] }),
      ]);

      setRecords(fRes.data);
      setPayments(pRes.data);
      setSummary(sRes.data);
      setCourses(cRes.data);
    } catch (err) {
      setError({ err });
    } finally {
      setLoading(false);
    }
  }, [
    token,
    user,
    courseFilter,
    monthFilter,
    yearFilter,
    statusFilter,
    methodFilter,
    search,
    isStaff,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function openReceipt(paymentId: string) {
    if (!token) return;
    try {
      const res = await apiFetch<ReceiptData>(
        `/fees/payments/${paymentId}/receipt`,
        { token }
      );
      setReceipt(res.data);
    } catch (err) {
      toast.error(apiErrorMessage(err, t.fees.receiptLoadFailed));
    }
  }

  async function handleGenerateFees() {
    if (!token) return;
    setGenerating(true);
    try {
      const res = await apiFetch<{
        createdCount: number;
        skippedCount: number;
      }>("/fees/generate", {
        method: "POST",
        token,
        body: JSON.stringify({
          billingMonth: genMonth,
          billingYear: genYear,
          ...(genCourseId ? { courseId: genCourseId } : {}),
        }),
      });
      toast.success(
        t.fees.generatedToast(
          fmtNumber(res.data.createdCount),
          fmtNumber(res.data.skippedCount)
        )
      );
      setGenerateOpen(false);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.fees.generateFailed));
    } finally {
      setGenerating(false);
    }
  }

  function openPayModal(rec: FeeRecordItem) {
    setPayTarget(rec);
    setPayAmount(String(rec.remainingDue));
    setPayMethod("CASH");
    setPayRef("");
    setPayNotes("");
    setPayIdemKey(`pay-${rec.id}-${Date.now()}`);
  }

  async function handleRecordPayment() {
    if (!token || !payTarget) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      toast.error(t.common.validation.positiveAmount);
      return;
    }
    setPaying(true);
    try {
      const res = await apiFetch<{
        payment: { id: string; receiptNumber: string };
      }>(`/fees/${payTarget.id}/payments`, {
        method: "POST",
        token,
        body: JSON.stringify({
          amount: amt,
          paymentMethod: payMethod,
          transactionRef: payRef.trim() || null,
          notes: payNotes.trim() || null,
          idempotencyKey: payIdemKey,
        }),
      });
      toast.success(t.fees.paymentRecordedToast(res.data.payment.receiptNumber));
      setPayTarget(null);
      await loadData();
      await openReceipt(res.data.payment.id);
    } catch (err) {
      toast.error(apiErrorMessage(err, t.fees.paymentFailed));
    } finally {
      setPaying(false);
    }
  }

  async function handleSaveDiscount() {
    if (!token || !discountTarget) return;
    setSavingDiscount(true);
    try {
      await apiFetch(`/fees/${discountTarget.id}/discount`, {
        method: "PATCH",
        token,
        body: JSON.stringify({
          discountAmount: Number(discountVal),
          notes: discountNotes.trim() || null,
        }),
      });
      toast.success(t.fees.discountUpdatedToast);
      setDiscountTarget(null);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.fees.discountFailed));
    } finally {
      setSavingDiscount(false);
    }
  }

  async function handleCreateAdjustment() {
    if (!token || !adjustTarget) return;
    setAdjusting(true);
    try {
      await apiFetch(`/fees/${adjustTarget.id}/adjustments`, {
        method: "POST",
        token,
        body: JSON.stringify({
          amount: Number(adjAmount),
          direction: adjDirection,
          paymentMethod: "CASH",
          reason: adjReason.trim(),
          idempotencyKey: `adj-${adjustTarget.id}-${Date.now()}`,
        }),
      });
      toast.success(t.fees.adjustmentPostedToast);
      setAdjustTarget(null);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.fees.adjustmentFailed));
    } finally {
      setAdjusting(false);
    }
  }

  async function handleReversePayment() {
    if (!token || !reverseTarget) return;
    setReversing(true);
    try {
      await apiFetch(`/fees/payments/${reverseTarget.id}/reverse`, {
        method: "POST",
        token,
        body: JSON.stringify({
          amount: Number(revAmount),
          reason: revReason.trim(),
          idempotencyKey: `rev-${reverseTarget.id}-${Date.now()}`,
        }),
      });
      toast.success(t.fees.reversalRecordedToast);
      setReverseTarget(null);
      await loadData();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.fees.reversalFailed));
    } finally {
      setReversing(false);
    }
  }

  const topMethod = summary?.byMethod
    .slice()
    .sort((a, b) => b.netCollected - a.netCollected)[0];

  return (
    <RoleGuard
      allowedRoles={["CENTER_OWNER", "ADMIN_STAFF", "STUDENT", "GUARDIAN"]}
    >
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title={t.fees.pageTitle}
            description={t.fees.pageDesc}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {isStaff ? (
                  <Button onClick={() => setGenerateOpen(true)}>
                    <CalendarPlus className="h-4 w-4" />
                    {t.fees.generateMonthlyFees}
                  </Button>
                ) : null}
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setTab("ledger")}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      tab === "ledger"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600"
                    }`}
                  >
                    {t.fees.tabLedger}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("payments")}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      tab === "payments"
                        ? "bg-indigo-600 text-white"
                        : "text-slate-600"
                    }`}
                  >
                    {t.fees.tabPayments}
                  </button>
                  {isStaff ? (
                    <button
                      type="button"
                      onClick={() => setTab("reports")}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        tab === "reports"
                          ? "bg-indigo-600 text-white"
                          : "text-slate-600"
                      }`}
                    >
                      {t.fees.tabReports}
                    </button>
                  ) : null}
                </div>
              </div>
            }
          />

          {isStaff && summary ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title={t.fees.totalNetBilled}
                value={fmtCurrency(summary.totals.totalBilled)}
                icon={Wallet}
                tone="indigo"
              />
              <StatCard
                title={t.fees.collected}
                value={fmtCurrency(summary.totals.totalCollected)}
                icon={Banknote}
                tone="emerald"
              />
              <StatCard
                title={t.fees.outstandingDues}
                value={fmtCurrency(summary.totals.totalDue)}
                icon={AlertCircle}
                tone="rose"
              />
              <StatCard
                title={t.fees.topMethod}
                value={paymentMethodLabel(topMethod?.method ?? "CASH")}
                subtitle={t.fees.netLabel(
                  fmtCurrency(topMethod?.netCollected ?? 0)
                )}
                icon={CreditCard}
                tone="amber"
              />
            </div>
          ) : null}

          {error ? (
            <ErrorState
              message={apiErrorMessage(error.err, t.fees.loadFailed)}
              onRetry={() => void loadData()}
            />
          ) : null}

          {tab === "ledger" ? (
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>{t.fees.ledgerTitle}</CardTitle>
                  <CardDescription>{t.fees.ledgerDesc}</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.fees.searchStudentPlaceholder}
                    className="w-48 text-xs"
                  />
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
                    value={monthFilter}
                    onChange={(e) => setMonthFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.fees.allMonths}</option>
                    {t.enums.months.map((m, idx) => (
                      <option key={idx + 1} value={String(idx + 1)}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.fees.allYears}</option>
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={String(y)}>
                        {fmtNumber(y, { useGrouping: false })}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allStatuses}</option>
                    <option value="UNPAID">{statusLabel("UNPAID")}</option>
                    <option value="PARTIAL">{statusLabel("PARTIAL")}</option>
                    <option value="PAID">{statusLabel("PAID")}</option>
                  </select>
                </div>
              </CardHeader>

              {loading ? (
                <TableSkeleton />
              ) : records.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title={t.fees.emptyLedgerTitle}
                    description={t.fees.emptyLedgerDesc}
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{t.fees.colStudent}</TableHead>
                      <TableHead>{t.fees.colCoursePeriod}</TableHead>
                      <TableHead>{t.fees.colNetDue}</TableHead>
                      <TableHead>{t.fees.colPaid}</TableHead>
                      <TableHead>{t.fees.colBalance}</TableHead>
                      <TableHead>{t.common.status}</TableHead>
                      <TableHead className="text-right">
                        {t.common.actions}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {records.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>
                          <p className="font-medium text-slate-900">
                            {r.student.fullName}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            {r.student.studentCode}
                          </p>
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-medium text-slate-800">
                            {r.course.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {fmtMonthYear(r.billingMonth, r.billingYear)}
                            {r.discountAmount > 0
                              ? ` • ${t.fees.discountInline(fmtCurrency(r.discountAmount))}`
                              : ""}
                          </p>
                        </TableCell>
                        <TableCell>{fmtCurrency(r.netDue)}</TableCell>
                        <TableCell className="text-emerald-700 font-medium">
                          {fmtCurrency(r.amountPaid)}
                        </TableCell>
                        <TableCell className="font-semibold text-slate-900">
                          {fmtCurrency(r.remainingDue)}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={r.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            {isStaff && r.remainingDue > 0 ? (
                              <Button
                                size="sm"
                                onClick={() => openPayModal(r)}
                              >
                                {t.fees.pay}
                              </Button>
                            ) : null}
                            {isStaff ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setDiscountTarget(r);
                                  setDiscountVal(String(r.discountAmount));
                                  setDiscountNotes(r.notes ?? "");
                                }}
                              >
                                {t.fees.discountBtn}
                              </Button>
                            ) : null}
                            {isOwner ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                title={t.fees.adjustBtn}
                                onClick={() => {
                                  setAdjustTarget(r);
                                  setAdjDirection("CREDIT");
                                  setAdjAmount("");
                                  setAdjReason("");
                                }}
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                              </Button>
                            ) : null}
                            {r.feePayments[0] ? (
                              <Button
                                size="sm"
                                variant="outline"
                                title={t.fees.receipt}
                                onClick={() =>
                                  void openReceipt(r.feePayments[0]!.id)
                                }
                              >
                                <Receipt className="h-3.5 w-3.5" />
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          ) : null}

          {tab === "payments" ? (
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>{t.fees.paymentsHistoryTitle}</CardTitle>
                  <CardDescription>
                    {t.fees.paymentsHistoryDesc}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.fees.searchPaymentsPlaceholder}
                    className="w-48 text-xs"
                  />
                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">{t.common.allMethods}</option>
                    <option value="CASH">{paymentMethodLabel("CASH")}</option>
                    <option value="BKASH">
                      {paymentMethodLabel("BKASH")}
                    </option>
                    <option value="NAGAD">
                      {paymentMethodLabel("NAGAD")}
                    </option>
                    <option value="BANK_TRANSFER">
                      {paymentMethodLabel("BANK_TRANSFER")}
                    </option>
                  </select>
                </div>
              </CardHeader>
              {loading ? (
                <TableSkeleton />
              ) : payments.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title={t.fees.emptyPaymentsTitle}
                    description={t.fees.emptyPaymentsDesc}
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{t.fees.colReceipt}</TableHead>
                      <TableHead>{t.fees.colStudent}</TableHead>
                      <TableHead>{t.fees.colTypeDirection}</TableHead>
                      <TableHead>{t.fees.colMethod}</TableHead>
                      <TableHead>{t.fees.colAmount}</TableHead>
                      <TableHead>{t.fees.colDate}</TableHead>
                      <TableHead className="text-right">
                        {t.common.actions}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payments.map((p) => {
                      const alreadyRev = p.reversals.reduce(
                        (s, r) => s + r.amount,
                        0
                      );
                      const reversible = Math.max(0, p.amount - alreadyRev);
                      return (
                        <TableRow key={p.id}>
                          <TableCell>
                            <p className="font-mono text-xs font-semibold text-slate-900">
                              {p.receiptNumber}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {p.feeRecord.course.code} (
                              {fmtMonthYear(
                                p.feeRecord.billingMonth,
                                p.feeRecord.billingYear
                              )}
                              )
                            </p>
                          </TableCell>
                          <TableCell>
                            <p className="font-medium text-slate-900">
                              {p.student.fullName}
                            </p>
                            <p className="font-mono text-xs text-slate-500">
                              {p.student.studentCode}
                            </p>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant={
                                  p.direction === "CREDIT"
                                    ? "success"
                                    : "destructive"
                                }
                              >
                                {ledgerTypeLabel(p.entryType)} (
                                {ledgerDirectionLabel(p.direction)})
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <p className="font-medium">
                              {paymentMethodLabel(p.paymentMethod)}
                            </p>
                            {p.transactionRef ? (
                              <p className="font-mono text-slate-500">
                                {p.transactionRef}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell
                            className={`font-semibold ${
                              p.direction === "CREDIT"
                                ? "text-emerald-700"
                                : "text-rose-700"
                            }`}
                          >
                            {p.direction === "CREDIT" ? "+" : "-"}
                            {fmtCurrency(p.amount)}
                          </TableCell>
                          <TableCell className="text-xs">
                            {fmtDate(p.paidAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void openReceipt(p.id)}
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                {t.fees.receipt}
                              </Button>
                              {isOwner &&
                              p.entryType === "PAYMENT" &&
                              reversible > 0 ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  title={t.fees.reverse}
                                  className="text-rose-600"
                                  onClick={() => {
                                    setReverseTarget(p);
                                    setRevAmount(String(reversible));
                                    setRevReason("");
                                  }}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Card>
          ) : null}

          {tab === "reports" && isStaff && summary ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>{t.fees.monthlyCollectionTitle}</CardTitle>
                </CardHeader>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{t.fees.colPeriod}</TableHead>
                      <TableHead>{t.fees.colNetBilled}</TableHead>
                      <TableHead>{t.fees.collected}</TableHead>
                      <TableHead>{t.fees.colDue}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.byMonth.map((m) => (
                      <TableRow key={`${m.year}-${m.month}`}>
                        <TableCell className="font-medium">
                          {fmtMonthYear(m.month, m.year)}
                        </TableCell>
                        <TableCell>{fmtCurrency(m.billed)}</TableCell>
                        <TableCell className="text-emerald-700 font-medium">
                          {fmtCurrency(m.collected)}
                        </TableCell>
                        <TableCell className="text-rose-700 font-medium">
                          {fmtCurrency(m.due)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>{t.fees.methodBreakdownTitle}</CardTitle>
                </CardHeader>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{t.fees.colMethod}</TableHead>
                      <TableHead className="text-right">
                        {t.fees.colNetCollected}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.byMethod.map((m) => (
                      <TableRow key={m.method}>
                        <TableCell className="font-medium">
                          {paymentMethodLabel(m.method)}
                        </TableCell>
                        <TableCell className="text-right font-semibold text-slate-900">
                          {fmtCurrency(m.netCollected)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>
            </div>
          ) : null}
        </div>

        {/* Generate Monthly Fees Dialog */}
        <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.fees.genDialogTitle}</DialogTitle>
              <DialogDescription>
                {t.fees.genDialogDesc(
                  fmtNumber(user?.tenant?.websiteConfig?.defaultFeeDueDay ?? 10)
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.fees.billingMonth}
                  </label>
                  <select
                    value={genMonth}
                    onChange={(e) => setGenMonth(Number(e.target.value))}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    {t.enums.months.map((m, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.fees.billingYear}
                  </label>
                  <Input
                    type="number"
                    value={genYear}
                    onChange={(e) => setGenYear(Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.fees.courseFilterOptional}
                </label>
                <select
                  value={genCourseId}
                  onChange={(e) => setGenCourseId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">{t.common.allActiveCourses}</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setGenerateOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={generating}
                onClick={() => void handleGenerateFees()}
              >
                {generating ? t.fees.generating : t.fees.generateBills}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Record Payment Dialog */}
        <Dialog
          open={payTarget !== null}
          onOpenChange={(open) => {
            if (!open) setPayTarget(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.fees.payDialogTitle}</DialogTitle>
              <DialogDescription>
                {payTarget
                  ? t.fees.payDialogDesc(
                      payTarget.student.fullName,
                      payTarget.course.name,
                      fmtCurrency(payTarget.remainingDue)
                    )
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.fees.amountLabel}
                  </label>
                  <Input
                    type="number"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.fees.paymentMethodLabel}
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(e.target.value as typeof payMethod)
                    }
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="CASH">{paymentMethodLabel("CASH")}</option>
                    <option value="BKASH">
                      {paymentMethodLabel("BKASH")}
                    </option>
                    <option value="NAGAD">
                      {paymentMethodLabel("NAGAD")}
                    </option>
                    <option value="BANK_TRANSFER">
                      {paymentMethodLabel("BANK_TRANSFER")}
                    </option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.fees.trxRefLabel}
                </label>
                <Input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder={t.fees.trxRefPlaceholder}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.fees.notesLabel}
                </label>
                <Input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder={t.fees.optionalReceiptNote}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPayTarget(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={paying}
                onClick={() => void handleRecordPayment()}
              >
                {paying ? t.common.processing : t.fees.recordGenerateReceipt}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Discount Dialog */}
        <Dialog
          open={discountTarget !== null}
          onOpenChange={(open) => {
            if (!open) setDiscountTarget(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.fees.discountDialogTitle}</DialogTitle>
              <DialogDescription>
                {discountTarget
                  ? t.fees.discountDialogDesc(
                      discountTarget.student.fullName,
                      fmtCurrency(discountTarget.amountDue)
                    )
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.fees.discountAmountLabel}
                </label>
                <Input
                  type="number"
                  value={discountVal}
                  onChange={(e) => setDiscountVal(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.fees.reasonNotes}
                </label>
                <Input
                  value={discountNotes}
                  onChange={(e) => setDiscountNotes(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDiscountTarget(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={savingDiscount}
                onClick={() => void handleSaveDiscount()}
              >
                {savingDiscount ? t.common.saving : t.fees.saveDiscount}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Ledger Adjustment Dialog (Owner Only) */}
        <Dialog
          open={adjustTarget !== null}
          onOpenChange={(open) => {
            if (!open) setAdjustTarget(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.fees.adjustDialogTitle}</DialogTitle>
              <DialogDescription>
                {adjustTarget
                  ? t.fees.adjustDialogDesc(
                      adjustTarget.student.fullName,
                      fmtCurrency(adjustTarget.netDue),
                      fmtCurrency(adjustTarget.amountPaid)
                    )
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.fees.directionLabel}
                  </label>
                  <select
                    value={adjDirection}
                    onChange={(e) =>
                      setAdjDirection(e.target.value as "CREDIT" | "DEBIT")
                    }
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="CREDIT">{t.fees.creditDirection}</option>
                    <option value="DEBIT">{t.fees.debitDirection}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    {t.fees.amountLabel}
                  </label>
                  <Input
                    type="number"
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.fees.reasonRequired}
                </label>
                <Input
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder={t.fees.reasonPlaceholder}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAdjustTarget(null)}>
                {t.common.cancel}
              </Button>
              <Button
                disabled={adjusting || !adjReason.trim()}
                onClick={() => void handleCreateAdjustment()}
              >
                {adjusting ? t.common.processing : t.fees.postAdjustment}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Reverse Payment Dialog (Owner Only) */}
        <Dialog
          open={reverseTarget !== null}
          onOpenChange={(open) => {
            if (!open) setReverseTarget(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {t.fees.reverseDialogTitle(reverseTarget?.receiptNumber ?? "")}
              </DialogTitle>
              <DialogDescription>
                {reverseTarget
                  ? t.fees.reverseDialogDesc(
                      reverseTarget.student.fullName,
                      fmtCurrency(reverseTarget.amount)
                    )
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.fees.reversalAmountLabel}
                </label>
                <Input
                  type="number"
                  value={revAmount}
                  onChange={(e) => setRevAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  {t.fees.reversalReasonLabel}
                </label>
                <Input
                  value={revReason}
                  onChange={(e) => setRevReason(e.target.value)}
                  placeholder={t.fees.reversalReasonPlaceholder}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setReverseTarget(null)}>
                {t.common.cancel}
              </Button>
              <Button
                variant="destructive"
                disabled={reversing || !revReason.trim()}
                onClick={() => void handleReversePayment()}
              >
                {reversing ? t.common.processing : t.fees.confirmReversal}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Printable Receipt Modal */}
        <Dialog
          open={receipt !== null}
          onOpenChange={(open) => {
            if (!open) setReceipt(null);
          }}
        >
          <DialogContent
            id="printable-receipt"
            className="max-w-lg print:shadow-none print:border-0"
          >
            {receipt ? (
              <div className="space-y-4">
                <div className="border-b border-slate-200 pb-3 text-center">
                  <h2 className="text-lg font-bold text-slate-900">
                    {receipt.tenant.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {[receipt.tenant.address, receipt.tenant.phone]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                  <Badge className="mt-2" variant="secondary">
                    {t.fees.officialReceiptBadge}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-slate-500">{t.fees.receiptNoLabel}</p>
                    <p className="font-mono font-semibold text-slate-900">
                      {receipt.receiptNumber}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-500">
                      {t.fees.transactionDateLabel}
                    </p>
                    <p className="font-medium text-slate-900">
                      {fmtDateTime(receipt.paidAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t.fees.studentLabel}</p>
                    <p className="font-semibold text-slate-900">
                      {receipt.student.fullName} ({receipt.student.studentCode})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-500">
                      {t.fees.paymentMethodReceiptLabel}
                    </p>
                    <p className="font-medium text-slate-900">
                      {paymentMethodLabel(receipt.paymentMethod)}
                      {receipt.transactionRef
                        ? ` (${receipt.transactionRef})`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      {t.fees.coursePeriodReceiptLabel}
                    </span>
                    <span className="font-medium text-slate-900">
                      {receipt.feeRecord.course.name} (
                      {fmtMonthYear(
                        receipt.feeRecord.billingMonth,
                        receipt.feeRecord.billingYear
                      )}
                      )
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      {t.fees.entryTypeLabel}
                    </span>
                    <span className="font-medium">
                      {ledgerTypeLabel(receipt.entryType)} (
                      {ledgerDirectionLabel(receipt.direction)})
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
                    <span>{t.fees.transactionAmountLabel}</span>
                    <span>{fmtCurrency(receipt.amount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{t.fees.totalPaidOnBillLabel}</span>
                    <span>
                      {fmtCurrency(receipt.feeRecord.amountPaid)} /{" "}
                      {fmtCurrency(
                        receipt.feeRecord.amountDue -
                          receipt.feeRecord.discountAmount
                      )}
                    </span>
                  </div>
                </div>

                {receipt.notes ? (
                  <p className="text-xs text-slate-600">
                    <strong>{t.fees.notesPrefix}</strong> {receipt.notes}
                  </p>
                ) : null}

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                  <span>
                    {t.fees.recordedByLabel}{" "}
                    {receipt.recordedBy?.name || t.fees.recordedBySystem}
                  </span>
                  <span>
                    {t.fees.statusReceiptLabel}{" "}
                    {statusLabel(receipt.feeRecord.status)}
                  </span>
                </div>

                <DialogFooter className="no-print print:hidden">
                  <Button variant="outline" onClick={() => setReceipt(null)}>
                    {t.common.close}
                  </Button>
                  <Button onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    {t.fees.printReceipt}
                  </Button>
                </DialogFooter>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      </AppShell>
    </RoleGuard>
  );
}
