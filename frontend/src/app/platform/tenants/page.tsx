"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, Power } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTable, type DataTableColumn } from "@/components/shared/data-table";
import { PageHeader } from "@/components/shared/page-header";
import { ErrorState } from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
import type { PlatformTenantItem, SubscriptionPlan } from "@/types";

export default function PlatformTenantsPage() {
  const { user, token } = useAuth();
  const { t, fmtNumber, fmtDate, planLabel, apiErrorMessage } = useLanguage();
  const [tenants, setTenants] = useState<PlatformTenantItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);
  const [selectedTenant, setSelectedTenant] =
    useState<PlatformTenantItem | null>(null);
  const [planDraft, setPlanDraft] = useState<SubscriptionPlan>("COMPLETE");
  const [savingPlan, setSavingPlan] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<PlatformTenantItem | null>(
    null
  );
  const [toggling, setToggling] = useState(false);

  const loadTenants = useCallback(async () => {
    if (!token || user?.role !== "SUPER_ADMIN") return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<PlatformTenantItem[]>(
        `/platform/tenants?status=${statusFilter}`,
        { token }
      );
      setTenants(res.data);
    } catch (err) {
      setError({ err });
    } finally {
      setLoading(false);
    }
  }, [token, user?.role, statusFilter]);

  useEffect(() => {
    void loadTenants();
  }, [loadTenants]);

  async function handleSavePlan() {
    if (!token || !selectedTenant) return;
    setSavingPlan(true);
    try {
      await apiFetch(`/platform/tenants/${selectedTenant.id}`, {
        method: "PATCH",
        token,
        body: JSON.stringify({ subscriptionPlan: planDraft }),
      });
      toast.success(t.platform.planUpdated);
      setSelectedTenant(null);
      await loadTenants();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.platform.planUpdateFailed));
    } finally {
      setSavingPlan(false);
    }
  }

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
        t.platform.updateStatusSuccess(toggleTarget.name, toggleTarget.isActive)
      );
      setToggleTarget(null);
      await loadTenants();
    } catch (err) {
      toast.error(apiErrorMessage(err, t.platform.updateStatusFailed));
    } finally {
      setToggling(false);
    }
  }

  const columns: DataTableColumn<PlatformTenantItem>[] = [
    {
      key: "name",
      header: t.platform.coachingCenter,
      render: (item) => (
        <div>
          <p className="font-medium text-slate-900">{item.name}</p>
          <p className="font-mono text-xs text-slate-500">/{item.slug}</p>
        </div>
      ),
    },
    {
      key: "contact",
      header: t.platform.contact,
      render: (item) => (
        <div className="text-xs text-slate-600">
          <p>{item.email || "—"}</p>
          <p>{item.phone || "—"}</p>
        </div>
      ),
    },
    {
      key: "plan",
      header: t.platform.plan,
      render: (item) => <StatusBadge status={item.subscriptionPlan} />,
    },
    {
      key: "status",
      header: t.common.status,
      render: (item) => (
        <StatusBadge status={item.isActive ? "ACTIVE" : "INACTIVE"} />
      ),
    },
    {
      key: "capacity",
      header: t.platform.capacity,
      render: (item) => (
        <span className="text-xs text-slate-600">
          {t.platform.capacityCounts(
            fmtNumber(item.counts.students),
            fmtNumber(item.counts.teachers),
            fmtNumber(item.counts.batches)
          )}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: t.platform.created,
      render: (item) => fmtDate(item.createdAt),
    },
    {
      key: "actions",
      header: t.common.actions,
      className: "text-right",
      render: (item) => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSelectedTenant(item);
              setPlanDraft(item.subscriptionPlan);
            }}
          >
            <Eye className="h-3.5 w-3.5" />
            {t.common.details}
          </Button>
          <Button
            size="sm"
            variant={item.isActive ? "outline" : "default"}
            onClick={() => setToggleTarget(item)}
          >
            <Power className="h-3.5 w-3.5" />
            {item.isActive ? t.platform.deactivate : t.platform.activate}
          </Button>
        </div>
      ),
    },
  ];

  const filterLabels: Record<"all" | "active" | "inactive", string> = {
    all: t.platform.filterAll,
    active: t.platform.filterActive,
    inactive: t.platform.filterInactive,
  };

  return (
    <RoleGuard allowedRoles={["SUPER_ADMIN"]}>
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title={t.platform.tenantsPageTitle}
            description={t.platform.tenantsPageDesc}
          />

          {error ? (
            <ErrorState
              message={apiErrorMessage(error.err, t.platform.loadTenantsFailed)}
              onRetry={() => void loadTenants()}
            />
          ) : (
            <DataTable
              data={tenants}
              columns={columns}
              keyExtractor={(item) => item.id}
              isLoading={loading}
              searchPlaceholder={t.platform.searchPlaceholder}
              searchFilter={(item, q) =>
                item.name.toLowerCase().includes(q) ||
                item.slug.toLowerCase().includes(q) ||
                (item.email ?? "").toLowerCase().includes(q)
              }
              toolbarExtra={
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {(["all", "active", "inactive"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                        statusFilter === s
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {filterLabels[s]}
                    </button>
                  ))}
                </div>
              }
            />
          )}
        </div>

        {/* Tenant Details & Subscription Modal */}
        <Dialog
          open={selectedTenant !== null}
          onOpenChange={(open) => {
            if (!open) setSelectedTenant(null);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{selectedTenant?.name}</DialogTitle>
              <DialogDescription>{t.platform.tenantModalDesc}</DialogDescription>
            </DialogHeader>
            {selectedTenant ? (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                  <div>
                    <p className="text-slate-500">{t.platform.slug}</p>
                    <p className="font-mono font-medium text-slate-900">
                      /{selectedTenant.slug}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t.common.status}</p>
                    <div className="mt-0.5">
                      <StatusBadge
                        status={selectedTenant.isActive ? "ACTIVE" : "INACTIVE"}
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-slate-500">{t.platform.address}</p>
                    <p className="font-medium text-slate-900">
                      {selectedTenant.address || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">{t.platform.usersCourses}</p>
                    <p className="font-medium text-slate-900">
                      {t.platform.usersCoursesCounts(
                        fmtNumber(selectedTenant.counts.users),
                        fmtNumber(selectedTenant.counts.courses)
                      )}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    {t.platform.subscriptionPlan}
                  </label>
                  <select
                    value={planDraft}
                    onChange={(e) =>
                      setPlanDraft(e.target.value as SubscriptionPlan)
                    }
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="STARTER">{planLabel("STARTER")}</option>
                    <option value="PROFESSIONAL">
                      {planLabel("PROFESSIONAL")}
                    </option>
                    <option value="COMPLETE">{planLabel("COMPLETE")}</option>
                  </select>
                </div>
              </div>
            ) : null}
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setSelectedTenant(null)}
              >
                {t.common.close}
              </Button>
              <Button
                disabled={savingPlan}
                onClick={() => void handleSavePlan()}
              >
                {savingPlan ? t.common.saving : t.platform.savePlan}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={toggleTarget !== null}
          onOpenChange={(open) => {
            if (!open) setToggleTarget(null);
          }}
          title={t.platform.toggleTenantTitle(Boolean(toggleTarget?.isActive))}
          description={t.platform.toggleTenantDesc(toggleTarget?.name ?? "")}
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
