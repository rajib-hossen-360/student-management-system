"use client";

import Link from "next/link";
import { Layers } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { UserRole } from "@/types";

export function ModuleShellPage({
  title,
  description,
  phaseLabel,
  allowedRoles,
}: {
  title: string;
  description: string;
  phaseLabel: string;
  allowedRoles: UserRole[];
}) {
  return (
    <RoleGuard allowedRoles={allowedRoles}>
      <AppShell>
        <div className="space-y-6">
          <PageHeader
            title={title}
            description={description}
            actions={<Badge variant="secondary">{phaseLabel}</Badge>}
          />
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Layers className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                {title} — Scheduled for {phaseLabel}
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-slate-500">
                Role-based access control and navigation routing are active for
                this module. Full interactive CRUD and workflows will be built
                in {phaseLabel}.
              </p>
              <Button variant="outline" className="mt-5" asChild>
                <Link href="/dashboard">Back to Dashboard</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </AppShell>
    </RoleGuard>
  );
}
