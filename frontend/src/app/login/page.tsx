"use client";

import { useEffect, useState } from "react";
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
import { ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { DEMO_ACCOUNTS, getDefaultRouteForRole } from "@/lib/rbac";
import type { UserRole } from "@/types";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginValues = z.infer<typeof loginSchema>;

const DEMO_PASSWORD =
  process.env.NEXT_PUBLIC_DEMO_PASSWORD || "Demo@2026!";

export default function LoginPage() {
  const { user, isLoading, login } = useAuth();
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeDemoRole, setActiveDemoRole] = useState<UserRole | null>(null);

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
      toast.success(`Signed in as ${signedInUser.name}`);
      router.replace(getDefaultRouteForRole(signedInUser.role));
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Unable to sign in. Verify the backend server is running.";
      setAuthError(msg);
      toast.error(msg);
    }
  }

  async function onSubmit(values: LoginValues) {
    setActiveDemoRole(null);
    await performLogin(values.email, values.password);
  }

  async function handleDemoLogin(role: UserRole, email: string) {
    setActiveDemoRole(role);
    form.setValue("email", email);
    form.setValue("password", DEMO_PASSWORD);
    try {
      await performLogin(email, DEMO_PASSWORD);
    } finally {
      setActiveDemoRole(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
              BF
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Bright Future Coaching Center
              </p>
              <p className="text-[11px] text-slate-500">
                Multi-Tenant Coaching Management Demo
              </p>
            </div>
          </Link>
          <Button variant="outline" size="sm" asChild>
            <Link href="/">Back to Website</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid w-full gap-8 lg:grid-cols-12 lg:items-start">
          {/* Standard Email + Password Login Form */}
          <Card className="lg:col-span-5">
            <CardHeader className="space-y-1.5 pb-4">
              <div className="flex items-center gap-2 text-xs font-medium text-indigo-600">
                <ShieldCheck className="h-4 w-4" />
                <span>Backend-Verified JWT Authentication</span>
              </div>
              <CardTitle className="text-xl">Sign in to your account</CardTitle>
              <CardDescription>
                Enter your credentials or select a demo role card to test RBAC
                and multi-tenant isolation.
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
                    Email Address
                  </label>
                  <Input
                    type="email"
                    autoComplete="email"
                    placeholder="owner@brightfuture.demo"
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
                    Password
                  </label>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter password"
                      className="pr-10"
                      {...form.register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={showPassword ? "Hide password" : "Show password"}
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
                  {form.formState.isSubmitting ? "Signing in..." : "Sign In"}
                </Button>
              </form>

              <div className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <p className="font-medium text-slate-800">Demo Credentials Note</p>
                <p className="mt-1">
                  All 6 demo accounts use seeded bcrypt hashes verified via{" "}
                  <code className="rounded bg-slate-200/70 px-1 py-0.5 text-[11px]">
                    POST /api/v1/auth/login
                  </code>
                  . Default demo password:{" "}
                  <code className="rounded bg-slate-200/70 px-1 py-0.5 text-[11px]">
                    {DEMO_PASSWORD}
                  </code>
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Six Backend-Verified Demo Role Login Cards */}
          <div className="lg:col-span-7 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                One-Click Demo Role Sign-In
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Select any role below to authenticate directly with the backend
                and inspect role-scoped navigation and data isolation.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {DEMO_ACCOUNTS.map((account) => {
                const isSigningIn = activeDemoRole === account.role;
                return (
                  <Card
                    key={account.role}
                    className="transition-all hover:border-indigo-300 hover:shadow-sm"
                  >
                    <CardContent className="flex h-full flex-col justify-between p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900">
                            {account.title}
                          </h3>
                          <Badge
                            variant={
                              account.role === "SUPER_ADMIN"
                                ? "default"
                                : "secondary"
                            }
                          >
                            {account.role}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs font-medium text-indigo-600">
                          {account.subtitle}
                        </p>
                        <p className="mt-1.5 text-xs text-slate-500">
                          {account.scopeNote}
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
                            ? "Authenticating..."
                            : `Sign in as ${account.title}`}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
