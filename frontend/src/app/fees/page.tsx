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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/formatters";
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

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export default function FeesPage() {
  const { user, token } = useAuth();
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
  const [error, setError] = useState<string | null>(null);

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
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load fee data"
      );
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
        `Generated ${res.data.createdCount} fee record(s), skipped ${res.data.skippedCount} existing.`
      );
      setGenerateOpen(false);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to generate fees"
      );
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
      toast.error("Enter a valid positive payment amount");
      return;
    }
    setPaying(true);
    try {
      const res = await apiFetch<{ payment: { id: string; receiptNumber: string } }>(
        `/fees/${payTarget.id}/payments`,
        {
          method: "POST",
          token,
          body: JSON.stringify({
            amount: amt,
            paymentMethod: payMethod,
            transactionRef: payRef.trim() || null,
            notes: payNotes.trim() || null,
            idempotencyKey: payIdemKey,
          }),
        }
      );
      toast.success(
        `Payment recorded (${res.data.payment.receiptNumber})`
      );
      setPayTarget(null);
      await loadData();
      await openReceipt(res.data.payment.id);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Payment failed"
      );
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
      toast.success("Discount updated");
      setDiscountTarget(null);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to update discount"
      );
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
      toast.success("Ledger adjustment posted");
      setAdjustTarget(null);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Adjustment failed"
      );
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
      toast.success("Reversal entry recorded in ledger");
      setReverseTarget(null);
      await loadData();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Reversal failed"
      );
    } finally {
      setReversing(false);
    }
  }

  async function openReceipt(paymentId: string) {
    if (!token) return;
    try {
      const res = await apiFetch<ReceiptData>(
        `/fees/payments/${paymentId}/receipt`,
        { token }
      );
      setReceipt(res.data);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to load receipt"
      );
    }
  }

  return (
    <RoleGuard
      allowedRoles={["CENTER_OWNER", "ADMIN_STAFF", "STUDENT", "GUARDIAN"]}
    >
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title="Fee Management & Ledger"
            description="Course-specific monthly tuition billing, append-only payment receipts, and collection analytics."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {isStaff ? (
                  <Button onClick={() => setGenerateOpen(true)}>
                    <CalendarPlus className="h-4 w-4" />
                    Generate Monthly Fees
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
                    Fee Ledger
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
                    Payments & Receipts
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
                      Collection Reports
                    </button>
                  ) : null}
                </div>
              </div>
            }
          />

          {isStaff && summary ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Total Net Billed"
                value={formatCurrency(summary.totals.totalBilled)}
                icon={Wallet}
                tone="indigo"
              />
              <StatCard
                title="Total Collected"
                value={formatCurrency(summary.totals.totalCollected)}
                icon={Banknote}
                tone="emerald"
              />
              <StatCard
                title="Outstanding Dues"
                value={formatCurrency(summary.totals.totalDue)}
                icon={AlertCircle}
                tone="rose"
              />
              <StatCard
                title="Top Method"
                value={
                  summary.byMethod.slice().sort((a, b) => b.netCollected - a.netCollected)[0]
                    ?.method ?? "CASH"
                }
                subtitle={`Net: ${formatCurrency(
                  summary.byMethod.slice().sort((a, b) => b.netCollected - a.netCollected)[0]
                    ?.netCollected ?? 0
                )}`}
                icon={CreditCard}
                tone="amber"
              />
            </div>
          ) : null}

          {error ? (
            <ErrorState message={error} onRetry={() => void loadData()} />
          ) : null}

          {tab === "ledger" ? (
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Student Fee Ledger</CardTitle>
                  <CardDescription>
                    Course-specific monthly fee bills and remaining balances
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search student name or ID..."
                    className="w-48 text-xs"
                  />
                  {courses.length > 0 ? (
                    <select
                      value={courseFilter}
                      onChange={(e) => setCourseFilter(e.target.value)}
                      className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                    >
                      <option value="ALL">All Courses</option>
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
                    <option value="ALL">All Months</option>
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={String(idx + 1)}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">All Years</option>
                    <option value="2025">2025</option>
                    <option value="2026">2026</option>
                    <option value="2027">2027</option>
                    <option value="2028">2028</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="UNPAID">Unpaid</option>
                    <option value="PARTIAL">Partial</option>
                    <option value="PAID">Paid</option>
                  </select>
                </div>
              </CardHeader>

              {loading ? (
                <TableSkeleton />
              ) : records.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title="No fee records found"
                    description="Adjust filters or generate monthly tuition bills."
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Student</TableHead>
                      <TableHead>Course / Period</TableHead>
                      <TableHead>Net Due</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Balance</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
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
                            {MONTHS[r.billingMonth - 1]} {r.billingYear}
                            {r.discountAmount > 0
                              ? ` • Discount ${formatCurrency(r.discountAmount)}`
                              : ""}
                          </p>
                        </TableCell>
                        <TableCell>{formatCurrency(r.netDue)}</TableCell>
                        <TableCell className="text-emerald-700 font-medium">
                          {formatCurrency(r.amountPaid)}
                        </TableCell>
                        <TableCell className="font-semibold text-slate-900">
                          {formatCurrency(r.remainingDue)}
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
                                Pay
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
                                Discount
                              </Button>
                            ) : null}
                            {isOwner ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Ledger Adjustment"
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
                  <CardTitle>Append-Only Payment & Ledger History</CardTitle>
                  <CardDescription>
                    Immutable PAYMENT, REVERSAL, and ADJUSTMENT transactions
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Receipt #, student, or ref..."
                    className="w-48 text-xs"
                  />
                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                  >
                    <option value="ALL">All Methods</option>
                    <option value="CASH">Cash</option>
                    <option value="BKASH">bKash</option>
                    <option value="NAGAD">Nagad</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                  </select>
                </div>
              </CardHeader>
              {loading ? (
                <TableSkeleton />
              ) : payments.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title="No payment transactions found"
                    description="Recorded payments and receipts will appear here."
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Receipt #</TableHead>
                      <TableHead>Student</TableHead>
                      <TableHead>Entry / Direction</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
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
                              {MONTHS[p.feeRecord.billingMonth - 1]}{" "}
                              {p.feeRecord.billingYear})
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
                                {p.entryType} ({p.direction})
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <p className="font-medium">{p.paymentMethod}</p>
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
                            {formatCurrency(p.amount)}
                          </TableCell>
                          <TableCell className="text-xs">
                            {formatDate(p.paidAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void openReceipt(p.id)}
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                Receipt
                              </Button>
                              {isOwner &&
                              p.entryType === "PAYMENT" &&
                              reversible > 0 ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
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
                  <CardTitle>Monthly Collection Summary</CardTitle>
                </CardHeader>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Period</TableHead>
                      <TableHead>Net Billed</TableHead>
                      <TableHead>Collected</TableHead>
                      <TableHead>Due</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.byMonth.map((m) => (
                      <TableRow key={`${m.year}-${m.month}`}>
                        <TableCell className="font-medium">
                          {MONTHS[m.month - 1]} {m.year}
                        </TableCell>
                        <TableCell>{formatCurrency(m.billed)}</TableCell>
                        <TableCell className="text-emerald-700 font-medium">
                          {formatCurrency(m.collected)}
                        </TableCell>
                        <TableCell className="text-rose-700 font-medium">
                          {formatCurrency(m.due)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>Collection by Payment Method</CardTitle>
                </CardHeader>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Method</TableHead>
                      <TableHead className="text-right">Net Collected</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.byMethod.map((m) => (
                      <TableRow key={m.method}>
                        <TableCell className="font-medium">{m.method}</TableCell>
                        <TableCell className="text-right font-semibold text-slate-900">
                          {formatCurrency(m.netCollected)}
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
              <DialogTitle>Generate Monthly Tuition Fees</DialogTitle>
              <DialogDescription>
                Generates course-specific monthly fee bills for active
                enrollments (Due day{" "}
                {user?.tenant?.websiteConfig?.defaultFeeDueDay ?? 10} from
                Institution Settings) while skipping existing records.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Billing Month
                  </label>
                  <select
                    value={genMonth}
                    onChange={(e) => setGenMonth(Number(e.target.value))}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    {MONTHS.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Billing Year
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
                  Course Filter (Optional)
                </label>
                <select
                  value={genCourseId}
                  onChange={(e) => setGenCourseId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">All Active Courses</option>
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
                Cancel
              </Button>
              <Button
                disabled={generating}
                onClick={() => void handleGenerateFees()}
              >
                {generating ? "Generating..." : "Generate Bills"}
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
              <DialogTitle>Record Tuition Payment</DialogTitle>
              <DialogDescription>
                {payTarget
                  ? `${payTarget.student.fullName} (${payTarget.course.name}) — Remaining Balance: ${formatCurrency(payTarget.remainingDue)}`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Amount (৳) *
                  </label>
                  <Input
                    type="number"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Payment Method *
                  </label>
                  <select
                    value={payMethod}
                    onChange={(e) =>
                      setPayMethod(e.target.value as typeof payMethod)
                    }
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="CASH">Cash</option>
                    <option value="BKASH">bKash</option>
                    <option value="NAGAD">Nagad</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Transaction Reference (Optional)
                </label>
                <Input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="bKash/Nagad/Bank TrxID"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Notes
                </label>
                <Input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional receipt note"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPayTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={paying}
                onClick={() => void handleRecordPayment()}
              >
                {paying ? "Processing..." : "Record & Generate Receipt"}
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
              <DialogTitle>Update Fee Discount</DialogTitle>
              <DialogDescription>
                {discountTarget
                  ? `${discountTarget.student.fullName} — Base Fee: ${formatCurrency(discountTarget.amountDue)}`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Discount Amount (৳)
                </label>
                <Input
                  type="number"
                  value={discountVal}
                  onChange={(e) => setDiscountVal(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Reason / Notes
                </label>
                <Input
                  value={discountNotes}
                  onChange={(e) => setDiscountNotes(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDiscountTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={savingDiscount}
                onClick={() => void handleSaveDiscount()}
              >
                {savingDiscount ? "Saving..." : "Apply Discount"}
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
              <DialogTitle>Post Ledger Adjustment</DialogTitle>
              <DialogDescription>
                Append-only adjustment entry for {adjustTarget?.student.fullName}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Direction *
                  </label>
                  <select
                    value={adjDirection}
                    onChange={(e) =>
                      setAdjDirection(e.target.value as "CREDIT" | "DEBIT")
                    }
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="CREDIT">CREDIT (Increase Paid)</option>
                    <option value="DEBIT">DEBIT (Decrease Paid)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">
                    Amount (৳) *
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
                  Audit Reason *
                </label>
                <Input
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Required explanation for audit trail"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAdjustTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={adjusting || !adjReason.trim()}
                onClick={() => void handleCreateAdjustment()}
              >
                {adjusting ? "Posting..." : "Post Adjustment"}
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
              <DialogTitle>Reverse Payment ({reverseTarget?.receiptNumber})</DialogTitle>
              <DialogDescription>
                Creates an append-only REVERSAL (DEBIT) entry and updates the
                student&apos;s fee balance transactionally.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Reversal Amount (৳) *
                </label>
                <Input
                  type="number"
                  value={revAmount}
                  onChange={(e) => setRevAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  Reversal Reason *
                </label>
                <Input
                  value={revReason}
                  onChange={(e) => setRevReason(e.target.value)}
                  placeholder="e.g. Incorrect entry / bounced transfer"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setReverseTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={reversing || !revReason.trim()}
                onClick={() => void handleReversePayment()}
              >
                {reversing ? "Reversing..." : "Confirm Reversal"}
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
                    {receipt.tenant.address || "Dhanmondi, Dhaka"} •{" "}
                    {receipt.tenant.phone || ""}
                  </p>
                  <Badge className="mt-2" variant="secondary">
                    OFFICIAL PAYMENT RECEIPT
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-slate-500">Receipt No.</p>
                    <p className="font-mono font-semibold text-slate-900">
                      {receipt.receiptNumber}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-500">Transaction Date</p>
                    <p className="font-medium text-slate-900">
                      {formatDateTime(receipt.paidAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Student</p>
                    <p className="font-semibold text-slate-900">
                      {receipt.student.fullName} ({receipt.student.studentCode})
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-slate-500">Payment Method</p>
                    <p className="font-medium text-slate-900">
                      {receipt.paymentMethod}
                      {receipt.transactionRef
                        ? ` (${receipt.transactionRef})`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Course & Period</span>
                    <span className="font-medium text-slate-900">
                      {receipt.feeRecord.course.name} (
                      {MONTHS[receipt.feeRecord.billingMonth - 1]}{" "}
                      {receipt.feeRecord.billingYear})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Entry Type</span>
                    <span className="font-medium">
                      {receipt.entryType} ({receipt.direction})
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
                    <span>Transaction Amount</span>
                    <span>{formatCurrency(receipt.amount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Total Paid on Bill</span>
                    <span>
                      {formatCurrency(receipt.feeRecord.amountPaid)} /{" "}
                      {formatCurrency(
                        receipt.feeRecord.amountDue -
                          receipt.feeRecord.discountAmount
                      )}
                    </span>
                  </div>
                </div>

                {receipt.notes ? (
                  <p className="text-xs text-slate-600">
                    <strong>Notes:</strong> {receipt.notes}
                  </p>
                ) : null}

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
                  <span>
                    Recorded by: {receipt.recordedBy?.name || "System"}
                  </span>
                  <span>Status: {receipt.feeRecord.status}</span>
                </div>

                <DialogFooter className="no-print print:hidden">
                  <Button variant="outline" onClick={() => setReceipt(null)}>
                    Close
                  </Button>
                  <Button onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    Print Receipt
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
