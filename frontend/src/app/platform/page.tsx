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
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
import type { PlatformOverviewResponse } from "@/types";

export default function PlatformOverviewPage() {
  const { user, token } = useAuth();
  const {
    t,
    fmtNumber,
    fmtDate,
    fmtDateTime,
    actionLabel,
    statusLabel,
    apiErrorMessage,
  } = useLanguage();
  const [data, setData] = useState<PlatformOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);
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
      setError({ err });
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
        t.platform.updateStatusSuccess(
          toggleTarget.name,
          toggleTarget.isActive
        )
      );
      setToggleTarget(null);
      await fetchOverview();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.platform.updateStatusFailed));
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
          <ErrorState
            message={apiErrorMessage(error.err, t.platform.loadFailed)}
            onRetry={() => void fetchOverview()}
          />
        ) : data ? (
          <div className="space-y-6">
            <PageHeader
              title={t.platform.overviewTitle}
              description={t.platform.overviewDesc}
              actions={
                <Button variant="outline" asChild>
                  <Link href="/platform/tenants">
                    {t.platform.manageAllTenants}
                  </Link>
                </Button>
              }
            />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              <StatCard
                title={t.platform.totalCenters}
                value={fmtNumber(data.summary.totalCoachingCenters)}
                subtitle={t.platform.registeredTenants}
                icon={Building2}
                tone="indigo"
              />
              <StatCard
                title={t.platform.activeCenters}
                value={fmtNumber(data.summary.activeCoachingCenters)}
                subtitle={t.platform.operationalWorkspaces}
                icon={CheckCircle2}
                tone="emerald"
              />
              <StatCard
                title={t.platform.inactiveCenters}
                value={fmtNumber(data.summary.inactiveCoachingCenters)}
                subtitle={t.platform.suspendedWorkspaces}
                icon={XCircle}
                tone="rose"
              />
              <StatCard
                title={t.platform.platformStudents}
                value={fmtNumber(data.summary.totalManagedStudents)}
                subtitle={t.platform.aggregateCapacity}
                icon={Users}
                tone="indigo"
              />
              <StatCard
                title={t.platform.platformTeachers}
                value={fmtNumber(data.summary.totalManagedTeachers)}
                subtitle={t.platform.aggregateFaculty}
                icon={GraduationCap}
                tone="amber"
              />
              <StatCard
                title={t.platform.platformBatches}
                value={fmtNumber(data.summary.totalManagedBatches)}
                subtitle={t.platform.activeCohorts}
                icon={Layers}
                tone="slate"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>{t.platform.planOverviewTitle}</CardTitle>
                  <CardDescription>{t.platform.planOverviewDesc}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.subscriptionBreakdown.map((item) => ({
                          ...item,
                          planLabel: statusLabel(item.plan),
                        }))}
                        margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis
                          dataKey="planLabel"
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
                          name={t.platform.coachingCentersSeries}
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
                    {t.platform.activityLogTitle}
                  </CardTitle>
                  <CardDescription>{t.platform.activityLogDesc}</CardDescription>
                </CardHeader>
                <CardContent>
                  {data.recentActivities.length === 0 ? (
                    <EmptyState
                      title={t.platform.noEvents}
                      description={t.platform.noEventsDesc}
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
                              {actionLabel(act.action)}
                            </p>
                            <p className="text-xs text-slate-500">
                              {act.entityType} •{" "}
                              {act.user?.name ?? t.brand.systemActor}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs text-slate-400">
                            {fmtDateTime(act.createdAt)}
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
                  <CardTitle>{t.platform.tenantsTableTitle}</CardTitle>
                  <CardDescription>{t.platform.tenantsTableDesc}</CardDescription>
                </div>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t.platform.institution}</TableHead>
                    <TableHead>{t.platform.plan}</TableHead>
                    <TableHead>{t.common.status}</TableHead>
                    <TableHead>{t.platform.students}</TableHead>
                    <TableHead>{t.platform.teachers}</TableHead>
                    <TableHead>{t.platform.batches}</TableHead>
                    <TableHead>{t.platform.created}</TableHead>
                    <TableHead className="text-right">
                      {t.common.actions}
                    </TableHead>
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
                      <TableCell>{fmtNumber(tenant.counts.students)}</TableCell>
                      <TableCell>{fmtNumber(tenant.counts.teachers)}</TableCell>
                      <TableCell>{fmtNumber(tenant.counts.batches)}</TableCell>
                      <TableCell>{fmtDate(tenant.createdAt)}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant={tenant.isActive ? "outline" : "default"}
                          onClick={() => setToggleTarget(tenant)}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {tenant.isActive
                            ? t.platform.deactivate
                            : t.platform.activate}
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
              ? t.platform.deactivateConfirmTitle
              : t.platform.activateConfirmTitle
          }
          description={
            toggleTarget?.isActive
              ? t.platform.deactivateConfirmDesc(toggleTarget.name)
              : t.platform.activateConfirmDesc(toggleTarget?.name ?? "")
          }
          confirmLabel={
            toggleTarget?.isActive
              ? t.platform.deactivate
              : t.platform.activate
          }
          variant={toggleTarget?.isActive ? "destructive" : "default"}
          isPending={toggling}
          onConfirm={handleConfirmToggle}
        />
      </AppShell>
    </RoleGuard>
  );
}
