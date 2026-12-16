"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, ShieldCheck, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { getDefaultRouteForRole } from "@/lib/rbac";

export default function HomePage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
              BF
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Bright Future Coaching Center
              </p>
              <p className="text-[11px] text-slate-500">
                Academic & Admission Preparation • Dhanmondi, Dhaka
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {user ? (
              <Button asChild>
                <Link href={getDefaultRouteForRole(user.role)}>
                  Open Workspace
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href="/login">
                  Portal Login & Demo
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div className="max-w-3xl space-y-5">
          <Badge>Phase 5 Management Demo Active</Badge>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Shaping Academic Excellence & Competitive Success
          </h1>
          <p className="text-base text-slate-600 sm:text-lg">
            Welcome to Bright Future Coaching Center. Explore the multi-tenant
            SaaS management platform across six verified roles—with Student,
            Batch, Attendance, Fee Ledger, Admission Management, Examinations
            &amp; Results, and Notices inside the authenticated demo portal.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button size="lg" asChild>
              <Link href="/login">
                Launch Demo Login
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-12 grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-5 space-y-2">
              <Users className="h-5 w-5 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                50 Seeded Students & 5 Batches
              </h2>
              <p className="text-xs text-slate-500">
                Realistic SSC, HSC, and University Admission cohorts with
                multi-batch enrollments and guardian links.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5 space-y-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                6-Role RBAC & Tenant Isolation
              </h2>
              <p className="text-xs text-slate-500">
                Backend-verified JWT authentication, row-level scoping, and a
                dedicated Platform Super Admin console.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5 space-y-2">
              <BookOpen className="h-5 w-5 text-amber-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Admissions &amp; Examinations Portal
              </h2>
              <p className="text-xs text-slate-500">
                Admission Management and Examinations &amp; Results are
                available inside the authenticated demo portal. A separate
                public coaching website and public online admission form are not
                part of the current demo.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="mt-8 flex items-center gap-2 text-xs text-slate-500">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>
            Connected to PostgreSQL via Prisma 7.10.1 and Express REST API.
          </span>
        </div>
      </main>
    </div>
  );
}
