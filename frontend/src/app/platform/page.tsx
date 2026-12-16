"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Activity,
  Building2,
  CheckCircle2,
  GraduationCap,
  Layers,
  Power,
  Users,
  XCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import {
  DashboardSkeleton,
  EmptyState,
  ErrorState,
} from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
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
  formatDate,
  formatDateTime,
} from "@/lib/formatters";
import type { PlatformOverviewResponse } from "@/types";

export default function PlatformOverviewPage() {
  const { user, token } = useAuth();
  const [data, setData] = useState<PlatformOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<
    PlatformOverviewResponse["tenants"][number] | null
  >(null);
  const [toggling, setToggling] = useState(false);

  const fetchOverview = useCallback(async () => {
    if (!token || user?.role !== "SUPER_ADMIN") return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PlatformOverviewResponse>(
        "/platform/overview",
        { token }
      );
      setData(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load platform analytics"
      );
    } finally {
      setLoading(false);
    }
  }, [token, user?.role]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  async function handleConfirmToggle() {
    if (!token || !toggleTarget) return;
    setToggling(true);
    try {
      await apiFetch(`/platform/tenants/${toggleTarget.id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify({ isActive: !toggleTarget.isActive }),
      });
      toast.success(
        `${toggleTarget.name} has been ${
          toggleTarget.isActive ? "deactivated" : "activated"
        }`
      );
      setToggleTarget(null);
      await fetchOverview();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : "Failed to update tenant status"
      );
    } finally {
      setToggling(false);
    }
  }

  return (
    <RoleGuard allowedRoles={["SUPER_ADMIN"]}>
      <AppShell>
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void fetchOverview()} />
        ) : data ? (
          <div className="space-y-6">
            <PageHeader
              title="Platform Super Admin Overview"
              description="Multi-tenant coaching center directory, subscription breakdown, and platform-level capacity analytics."
              actions={
                <Button variant="outline" asChild>
                  <Link href="/platform/tenants">Manage All Tenants</Link>
                </Button>
              }
            />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <StatCard
                title="Total Centers"
                value={data.summary.totalCoachingCenters}
                subtitle="Registered tenants"
                icon={Building2}
                tone="indigo"
              />
              <StatCard
                title="Active Centers"
                value={data.summary.activeCoachingCenters}
                subtitle="Operational workspaces"
                icon={CheckCircle2}
                tone="emerald"
              />
              <StatCard
                title="Inactive Centers"
                value={data.summary.inactiveCoachingCenters}
                subtitle="Suspended workspaces"
                icon={XCircle}
                tone="rose"
              />
              <StatCard
                title="Platform Students"
                value={data.summary.totalManagedStudents}
                subtitle="Aggregate capacity"
                icon={Users}
                tone="indigo"
              />
              <StatCard
                title="Platform Teachers"
                value={data.summary.totalManagedTeachers}
                subtitle="Aggregate faculty"
                icon={GraduationCap}
                tone="amber"
              />
              <StatCard
                title="Platform Batches"
                value={data.summary.totalManagedBatches}
                subtitle="Active cohorts"
                icon={Layers}
                tone="slate"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>Subscription Plan Overview</CardTitle>
                  <CardDescription>
                    Distribution of coaching centers across SaaS packages
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.subscriptionBreakdown}
                        margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="plan"
                          tick={{ fontSize: 12, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 12, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="count"
                          name="Coaching Centers"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-indigo-600" />
                    Platform Activity Log
                  </CardTitle>
                  <CardDescription>
                    Tenant provisioning, activation changes, and platform events
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {data.recentActivities.length === 0 ? (
                    <EmptyState
                      title="No platform events yet"
                      description="Platform audit events will appear here."
                    />
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {data.recentActivities.map((act) => (
                        <div
                          key={act.id}
                          className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900">
                              {formatActionLabel(act.action)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {act.entityType} •{" "}
                              {act.user?.name ?? "System"}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs text-slate-400">
                            {formatDateTime(act.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Coaching Center Tenants</CardTitle>
                  <CardDescription>
                    Privacy-preserving platform view (no private student PII
                    exposed)
                  </CardDescription>
                </div>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Institution</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Students</TableHead>
                    <TableHead>Teachers</TableHead>
                    <TableHead>Batches</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.tenants.map((tenant) => (
                    <TableRow key={tenant.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium text-slate-900">
                            {tenant.name}
                          </p>
                          <p className="font-mono text-xs text-slate-500">
                            /{tenant.slug}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={tenant.subscriptionPlan} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge
                          status={tenant.isActive ? "ACTIVE" : "INACTIVE"}
                        />
                      </TableCell>
                      <TableCell>{tenant.counts.students}</TableCell>
                      <TableCell>{tenant.counts.teachers}</TableCell>
                      <TableCell>{tenant.counts.batches}</TableCell>
                      <TableCell>{formatDate(tenant.createdAt)}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant={tenant.isActive ? "outline" : "default"}
                          onClick={() => setToggleTarget(tenant)}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {tenant.isActive ? "Deactivate" : "Activate"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>
        ) : null}

        <ConfirmDialog
          open={toggleTarget !== null}
          onOpenChange={(open) => {
            if (!open) setToggleTarget(null);
          }}
          title={
            toggleTarget?.isActive
              ? "Deactivate Coaching Center?"
              : "Activate Coaching Center?"
          }
          description={
            toggleTarget?.isActive
              ? `Deactivating ${toggleTarget?.name} will immediately block all staff, teacher, student, and guardian logins for this workspace.`
              : `Activating ${toggleTarget?.name} will restore workspace access for all assigned users.`
          }
          confirmLabel={toggleTarget?.isActive ? "Deactivate" : "Activate"}
          variant={toggleTarget?.isActive ? "destructive" : "default"}
          isPending={toggling}
          onConfirm={handleConfirmToggle}
        />
      </AppShell>
    </RoleGuard>
  );
}
