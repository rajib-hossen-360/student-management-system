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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDate } from "@/lib/formatters";
import type { PlatformTenantItem, SubscriptionPlan } from "@/types";

export default function PlatformTenantsPage() {
  const { user, token } = useAuth();
  const [tenants, setTenants] = useState<PlatformTenantItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all"
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load tenants"
      );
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
      toast.success("Subscription plan updated");
      setSelectedTenant(null);
      await loadTenants();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to update plan"
      );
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
        `${toggleTarget.name} ${
          toggleTarget.isActive ? "deactivated" : "activated"
        }`
      );
      setToggleTarget(null);
      await loadTenants();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to update status"
      );
    } finally {
      setToggling(false);
    }
  }

  const columns: DataTableColumn<PlatformTenantItem>[] = [
    {
      key: "name",
      header: "Coaching Center",
      render: (t) => (
        <div>
          <p className="font-medium text-slate-900">{t.name}</p>
          <p className="font-mono text-xs text-slate-500">/{t.slug}</p>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      render: (t) => (
        <div className="text-xs text-slate-600">
          <p>{t.email || "—"}</p>
          <p>{t.phone || "—"}</p>
        </div>
      ),
    },
    {
      key: "plan",
      header: "Plan",
      render: (t) => <StatusBadge status={t.subscriptionPlan} />,
    },
    {
      key: "status",
      header: "Status",
      render: (t) => (
        <StatusBadge status={t.isActive ? "ACTIVE" : "INACTIVE"} />
      ),
    },
    {
      key: "capacity",
      header: "Capacity",
      render: (t) => (
        <span className="text-xs text-slate-600">
          {t.counts.students} students • {t.counts.teachers} teachers •{" "}
          {t.counts.batches} batches
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      render: (t) => formatDate(t.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      className: "text-right",
      render: (t) => (
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSelectedTenant(t);
              setPlanDraft(t.subscriptionPlan);
            }}
          >
            <Eye className="h-3.5 w-3.5" />
            Details
          </Button>
          <Button
            size="sm"
            variant={t.isActive ? "outline" : "default"}
            onClick={() => setToggleTarget(t)}
          >
            <Power className="h-3.5 w-3.5" />
            {t.isActive ? "Deactivate" : "Activate"}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <RoleGuard allowedRoles={["SUPER_ADMIN"]}>
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title="Coaching Center Tenants"
            description="Inspect tenant workspaces, adjust subscription packages, and manage workspace activation."
          />

          {error ? (
            <ErrorState message={error} onRetry={() => void loadTenants()} />
          ) : (
            <DataTable
              data={tenants}
              columns={columns}
              keyExtractor={(t) => t.id}
              isLoading={loading}
              searchPlaceholder="Search coaching center or slug..."
              searchFilter={(t, q) =>
                t.name.toLowerCase().includes(q) ||
                t.slug.toLowerCase().includes(q) ||
                (t.email ?? "").toLowerCase().includes(q)
              }
              toolbarExtra={
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {(["all", "active", "inactive"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatusFilter(s)}
                      className={`rounded-md px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                        statusFilter === s
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {s}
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
              <DialogDescription>
                Tenant workspace configuration and aggregate capacity.
              </DialogDescription>
            </DialogHeader>
            {selectedTenant ? (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                  <div>
                    <p className="text-slate-500">Slug</p>
                    <p className="font-mono font-medium text-slate-900">
                      /{selectedTenant.slug}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Status</p>
                    <div className="mt-0.5">
                      <StatusBadge
                        status={selectedTenant.isActive ? "ACTIVE" : "INACTIVE"}
                      />
                    </div>
                  </div>
                  <div>
                    <p className="text-slate-500">Address</p>
                    <p className="font-medium text-slate-900">
                      {selectedTenant.address || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Users / Courses</p>
                    <p className="font-medium text-slate-900">
                      {selectedTenant.counts.users} users •{" "}
                      {selectedTenant.counts.courses} courses
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Subscription Plan
                  </label>
                  <select
                    value={planDraft}
                    onChange={(e) =>
                      setPlanDraft(e.target.value as SubscriptionPlan)
                    }
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="STARTER">Starter Package</option>
                    <option value="PROFESSIONAL">Professional Package</option>
                    <option value="COMPLETE">Complete Package</option>
                  </select>
                </div>
              </div>
            ) : null}
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setSelectedTenant(null)}
              >
                Close
              </Button>
              <Button
                disabled={savingPlan}
                onClick={() => void handleSavePlan()}
              >
                {savingPlan ? "Saving..." : "Save Plan"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={toggleTarget !== null}
          onOpenChange={(open) => {
            if (!open) setToggleTarget(null);
          }}
          title={
            toggleTarget?.isActive
              ? "Deactivate Tenant Workspace?"
              : "Activate Tenant Workspace?"
          }
          description={`Confirm status change for ${toggleTarget?.name}.`}
          confirmLabel={toggleTarget?.isActive ? "Deactivate" : "Activate"}
          variant={toggleTarget?.isActive ? "destructive" : "default"}
          isPending={toggling}
          onConfirm={handleConfirmToggle}
        />
      </AppShell>
    </RoleGuard>
  );
}
