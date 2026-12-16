"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DashboardSkeleton } from "@/components/shared/state-views";
import { useAuth } from "@/lib/auth-context";
import { getDefaultRouteForRole } from "@/lib/rbac";
import { useLanguage } from "@/providers/language-provider";
import type { UserRole } from "@/types";

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const { user, isLoading } = useAuth();
  const { t, roleLabel } = useLanguage();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 lg:p-10">
        <DashboardSkeleton />
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (!allowedRoles.includes(user.role)) {
    const homeRoute = getDefaultRouteForRole(user.role);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-6">
        <LanguageSwitcher />
        <Card className="w-full max-w-md border-rose-200">
          <CardContent className="flex flex-col items-center p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-lg font-semibold text-slate-900">
              {t.roleGuard.restrictedTitle}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {t.roleGuard.restrictedPrefix}
              <strong>{roleLabel(user.role)}</strong>
              {t.roleGuard.restrictedSuffix}
            </p>
            <Button
              className="mt-6"
              onClick={() => router.replace(homeRoute)}
            >
              {t.roleGuard.returnDashboard}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
