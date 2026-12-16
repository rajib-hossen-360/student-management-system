"use client";

import { useCallback, useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Building2, Info, Save } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { PageHeader } from "@/components/shared/page-header";
import {
  DashboardSkeleton,
  ErrorState,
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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { InstitutionSettings } from "@/types/phase4";

const settingsSchema = z.object({
  name: z.string().trim().min(2, "Institution name is required").max(120),
  tagline: z.string().trim().max(240).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().email("Invalid email").or(z.literal("")),
  address: z.string().trim().max(255).optional(),
  logoText: z.string().trim().max(10).optional(),
  logoUrl: z.string().trim().max(300).optional(),
  establishedYear: z.coerce.number().int().min(1900).max(2100),
  academicSession: z.string().trim().max(40).optional(),
  defaultFeeDueDay: z.coerce.number().int().min(1).max(28),
  receiptPrefix: z.string().trim().max(16).optional(),
  officeHours: z.string().trim().max(120).optional(),
  heroHeadline: z.string().trim().max(240).optional(),
  heroSubheadline: z.string().trim().max(500).optional(),
  facebook: z.string().trim().max(255).optional(),
  youtube: z.string().trim().max(255).optional(),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

export default function SettingsPage() {
  const { user, token, refreshUser } = useAuth();
  const [tenant, setTenant] = useState<InstitutionSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      name: "",
      tagline: "",
      phone: "",
      email: "",
      address: "",
      logoText: "BF",
      logoUrl: "",
      establishedYear: 2018,
      academicSession: "2026-2027",
      defaultFeeDueDay: 10,
      receiptPrefix: "RCP",
      officeHours: "",
      heroHeadline: "",
      heroSubheadline: "",
      facebook: "",
      youtube: "",
    },
  });

  const loadSettings = useCallback(async () => {
    if (!token || user?.role !== "CENTER_OWNER") return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<InstitutionSettings>("/tenants/current", {
        token,
      });
      const d = res.data;
      setTenant(d);
      form.reset({
        name: d.name,
        tagline: d.tagline ?? "",
        phone: d.phone ?? "",
        email: d.email ?? "",
        address: d.address ?? "",
        logoText: d.websiteConfig?.logoText ?? "BF",
        logoUrl: d.websiteConfig?.logoUrl ?? "",
        establishedYear: d.websiteConfig?.establishedYear ?? 2018,
        academicSession: d.websiteConfig?.academicSession ?? "2026-2027",
        defaultFeeDueDay: d.websiteConfig?.defaultFeeDueDay ?? 10,
        receiptPrefix: d.websiteConfig?.receiptPrefix ?? "RCP",
        officeHours: d.websiteConfig?.officeHours ?? "",
        heroHeadline: d.websiteConfig?.heroHeadline ?? "",
        heroSubheadline: d.websiteConfig?.heroSubheadline ?? "",
        facebook: d.websiteConfig?.socialLinks?.facebook ?? "",
        youtube: d.websiteConfig?.socialLinks?.youtube ?? "",
      });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load settings"
      );
    } finally {
      setLoading(false);
    }
  }, [token, user?.role, form]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function onSubmit(values: SettingsFormValues) {
    if (!token) return;
    try {
      await apiFetch("/tenants/current", {
        method: "PATCH",
        token,
        body: JSON.stringify({
          name: values.name,
          tagline: values.tagline?.trim() || null,
          phone: values.phone?.trim() || null,
          email: values.email?.trim() || null,
          address: values.address?.trim() || null,
          websiteConfig: {
            logoText: values.logoText?.trim() || "BF",
            logoUrl: values.logoUrl?.trim() || null,
            establishedYear: values.establishedYear,
            academicSession: values.academicSession?.trim() || "2026-2027",
            defaultFeeDueDay: values.defaultFeeDueDay,
            receiptPrefix: values.receiptPrefix?.trim() || "RCP",
            officeHours: values.officeHours?.trim() || "",
            heroHeadline: values.heroHeadline?.trim() || "",
            heroSubheadline: values.heroSubheadline?.trim() || "",
            socialLinks: {
              facebook: values.facebook?.trim() || "",
              youtube: values.youtube?.trim() || "",
            },
          },
        }),
      });
      toast.success("Institution settings saved");
      await refreshUser();
      await loadSettings();
    } catch (err) {
      toast.error(
        err instanceof ApiClientError ? err.message : "Failed to save settings"
      );
    }
  }

  return (
    <RoleGuard allowedRoles={["CENTER_OWNER"]}>
      <AppShell>
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadSettings()} />
        ) : tenant ? (
          <div className="space-y-6">
            <PageHeader
              title="Institution Settings"
              description="Manage coaching center branding, contact information, academic defaults, and fee billing settings."
              actions={
                <div className="flex items-center gap-2">
                  <StatusBadge status={tenant.subscriptionPlan} />
                  <Badge variant="outline">/{tenant.slug}</Badge>
                </div>
              }
            />

            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-indigo-600" />
                      Institution & Contact Profile
                    </CardTitle>
                    <CardDescription>
                      Shown on official receipts and public portal pages
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">
                        Institution Name *
                      </label>
                      <Input {...form.register("name")} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">
                        Tagline
                      </label>
                      <Input {...form.register("tagline")} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Logo Short Badge
                        </label>
                        <Input {...form.register("logoText")} maxLength={10} />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Logo Image URL (Optional)
                        </label>
                        <Input {...form.register("logoUrl")} />
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Contact Phone
                        </label>
                        <Input {...form.register("phone")} />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Contact Email
                        </label>
                        <Input type="email" {...form.register("email")} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">
                        Campus Address
                      </label>
                      <Input {...form.register("address")} />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Academic, Fee & Website Configuration</CardTitle>
                    <CardDescription>
                      Default billing cycle and public website copy
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Academic Session
                        </label>
                        <Input {...form.register("academicSession")} />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Established Year
                        </label>
                        <Input
                          type="number"
                          {...form.register("establishedYear")}
                        />
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Default Monthly Due Day (1–28)
                        </label>
                        <Input
                          type="number"
                          {...form.register("defaultFeeDueDay")}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Receipt Prefix
                        </label>
                        <Input {...form.register("receiptPrefix")} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">
                        Office Hours
                      </label>
                      <Input {...form.register("officeHours")} />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-700">
                        Website Hero Headline
                      </label>
                      <Input {...form.register("heroHeadline")} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          Facebook Page URL
                        </label>
                        <Input {...form.register("facebook")} />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-slate-700">
                          YouTube Channel URL
                        </label>
                        <Input {...form.register("youtube")} />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  <Save className="h-4 w-4" />
                  {form.formState.isSubmitting
                    ? "Saving Settings..."
                    : "Save Institution Settings"}
                </Button>
              </div>
            </form>

            <Card className="border-slate-200 bg-slate-50/70">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Info className="h-4 w-4 text-indigo-600" />
                  Planned Commercial SaaS Capabilities (Not Active in Demo)
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 text-xs text-slate-600 sm:grid-cols-2 lg:grid-cols-3">
                <p>• Automated SMS & WhatsApp guardian alerts</p>
                <p>• Online bKash/Nagad/SSLCommerz payment gateway</p>
                <p>• Online MCQ exam engine & question bank</p>
                <p>• Multi-branch campus management</p>
                <p>• Recorded video LMS portal</p>
                <p>• Custom domain SSL provisioning</p>
              </CardContent>
            </Card>
          </div>
        ) : null}
      </AppShell>
    </RoleGuard>
  );
}
