"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, CheckCircle2, ShieldCheck, Users } from "lucide-react";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { getDefaultRouteForRole } from "@/lib/rbac";
import { useLanguage } from "@/providers/language-provider";

const IS_DEMO_LOGIN_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

export default function HomePage() {
  const { user } = useAuth();
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
              BF
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {t.brand.centerName}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {t.brand.centerSubtitle}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSwitcher />
            {user ? (
              <Button size="sm" asChild>
                <Link href={getDefaultRouteForRole(user.role)}>
                  <span className="hidden sm:inline">{t.landing.openWorkspaceCta}</span>
                  <span className="sm:hidden">{t.nav["/dashboard"]}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            ) : (
              <Button size="sm" asChild>
                <Link href="/login">
                  <span className="hidden sm:inline">{t.landing.portalLoginCta}</span>
                  <span className="sm:hidden">{t.login.signIn}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div className="max-w-3xl space-y-5">
          <Badge>{t.landing.phaseBadge}</Badge>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            {t.landing.heroTitle}
          </h1>
          <p className="text-base text-slate-600 sm:text-lg">
            {t.landing.heroDescription}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button size="lg" asChild>
              <Link href="/login">
                {IS_DEMO_LOGIN_ENABLED
                  ? t.landing.launchDemoLogin
                  : t.landing.portalLoginCta}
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
                {t.landing.card1Title}
              </h2>
              <p className="text-xs text-slate-500">{t.landing.card1Body}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5 space-y-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                {t.landing.card2Title}
              </h2>
              <p className="text-xs text-slate-500">{t.landing.card2Body}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-5 space-y-2">
              <BookOpen className="h-5 w-5 text-amber-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                {t.landing.card3Title}
              </h2>
              <p className="text-xs text-slate-500">{t.landing.card3Body}</p>
            </CardContent>
          </Card>
        </div>

        <div className="mt-8 flex items-center gap-2 text-xs text-slate-500">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{t.landing.stackNote}</span>
        </div>
      </main>
    </div>
  );
}
