"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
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
import { useAuth } from "@/lib/auth-context";
import { DEMO_ACCOUNTS, getDefaultRouteForRole } from "@/lib/rbac";
import { useLanguage } from "@/providers/language-provider";
import type { UserRole } from "@/types";

interface LoginValues {
  email: string;
  password: string;
}

const IS_DEMO_LOGIN_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

function getEnabledDemoPassword(): string | null {
  if (!IS_DEMO_LOGIN_ENABLED) {
    return null;
  }
  return process.env.NEXT_PUBLIC_DEMO_PASSWORD || "Demo@2026!";
}

export default function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const { t, roleLabel, apiErrorMessage } = useLanguage();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeDemoRole, setActiveDemoRole] = useState<UserRole | null>(null);

  const loginSchema = useMemo(
    () =>
      z.object({
        email: z.string().trim().email(t.common.validation.invalidEmail),
        password: z.string().min(1, t.common.validation.required),
      }),
    [t]
  );

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  useEffect(() => {
    if (!isLoading && user) {
      router.replace(getDefaultRouteForRole(user.role));
    }
  }, [isLoading, user, router]);

  async function performLogin(email: string, password: string) {
    setAuthError(null);
    try {
      const signedInUser = await login(email, password);
      toast.success(t.login.signedInToast(signedInUser.name));
      router.replace(getDefaultRouteForRole(signedInUser.role));
    } catch (error) {
      const msg = apiErrorMessage(error, t.login.unableToSignIn);
      setAuthError(msg);
      toast.error(msg);
    }
  }

  async function onSubmit(values: LoginValues) {
    setActiveDemoRole(null);
    await performLogin(values.email, values.password);
  }

  async function handleDemoLogin(role: UserRole, email: string) {
    const demoPassword = getEnabledDemoPassword();
    if (!demoPassword) {
      return;
    }
    setActiveDemoRole(role);
    form.setValue("email", email);
    form.setValue("password", demoPassword);
    try {
      await performLogin(email, demoPassword);
    } finally {
      setActiveDemoRole(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
              BF
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">
                {t.brand.centerName}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {t.brand.multiTenantDemo}
              </p>
            </div>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSwitcher />
            <Button variant="outline" size="sm" asChild>
              <Link href="/">{t.login.backToWebsite}</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        <div
          className={
            IS_DEMO_LOGIN_ENABLED
              ? "grid w-full gap-8 lg:grid-cols-12 lg:items-start"
              : "mx-auto w-full max-w-md"
          }
        >
          {/* Standard Email + Password Login Form */}
          <Card className={IS_DEMO_LOGIN_ENABLED ? "lg:col-span-5" : "w-full"}>
            <CardHeader className="space-y-1.5 pb-4">
              <div className="flex items-center gap-2 text-xs font-medium text-indigo-600">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{t.login.authBadge}</span>
              </div>
              <CardTitle className="text-xl">{t.login.title}</CardTitle>
              <CardDescription>
                {IS_DEMO_LOGIN_ENABLED
                  ? t.login.description
                  : t.login.standardDescription}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {authError ? (
                <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              ) : null}

              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    {t.login.emailLabel}
                  </label>
                  <Input
                    type="email"
                    autoComplete="email"
                    placeholder={t.login.emailPlaceholder}
                    {...form.register("email")}
                  />
                  {form.formState.errors.email ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.email.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    {t.login.passwordLabel}
                  </label>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder={t.login.passwordPlaceholder}
                      className="pr-10"
                      {...form.register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={
                        showPassword
                          ? t.login.hidePassword
                          : t.login.showPassword
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {form.formState.errors.password ? (
                    <p className="text-xs text-rose-600">
                      {form.formState.errors.password.message}
                    </p>
                  ) : null}
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={form.formState.isSubmitting || activeDemoRole !== null}
                >
                  <Lock className="h-4 w-4" />
                  {form.formState.isSubmitting
                    ? t.login.signingIn
                    : t.login.signIn}
                </Button>
              </form>

              {IS_DEMO_LOGIN_ENABLED ? (
                <div className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  <p className="font-medium text-slate-800">
                    {t.login.demoNoteTitle}
                  </p>
                  <p className="mt-1">
                    {t.login.demoNotePrefix}{" "}
                    <code className="rounded bg-slate-200/70 px-1 py-0.5 text-[11px]">
                      POST /api/v1/auth/login
                    </code>
                    . {t.login.demoNotePasswordLabel}{" "}
                    <code className="rounded bg-slate-200/70 px-1 py-0.5 text-[11px]">
                      {getEnabledDemoPassword()}
                    </code>
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Six Backend-Verified Demo Role Login Cards (flag-gated) */}
          {IS_DEMO_LOGIN_ENABLED ? (
            <div className="lg:col-span-7 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {t.login.demoSectionTitle}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {t.login.demoSectionDescription}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((account) => {
                  const isSigningIn = activeDemoRole === account.role;
                  const demoMeta = t.roles.demoAccounts[account.role];
                  return (
                    <Card
                      key={account.role}
                      className="transition-all hover:border-indigo-300 hover:shadow-sm"
                    >
                      <CardContent className="flex h-full flex-col justify-between p-4">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-slate-900">
                              {demoMeta.title}
                            </h3>
                            <Badge
                              variant={
                                account.role === "SUPER_ADMIN"
                                  ? "default"
                                  : "secondary"
                              }
                            >
                              {roleLabel(account.role)}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs font-medium text-indigo-600">
                            {demoMeta.subtitle}
                          </p>
                          <p className="mt-1.5 text-xs text-slate-500">
                            {demoMeta.scopeNote}
                          </p>
                          <p className="mt-2 truncate font-mono text-[11px] text-slate-600">
                            {account.email}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="mt-3 w-full justify-between"
                          disabled={
                            form.formState.isSubmitting || activeDemoRole !== null
                          }
                          onClick={() =>
                            void handleDemoLogin(account.role, account.email)
                          }
                        >
                          <span>
                            {isSigningIn
                              ? t.login.authenticating
                              : t.login.signInAs(demoMeta.title)}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
