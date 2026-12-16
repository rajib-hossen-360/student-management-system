"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Bell,
  BookOpen,
  Building2,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  User as UserIcon,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { getNavItemsForRole, ROLE_LABELS, type NavItem } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const ICONS: Record<NavItem["icon"], typeof LayoutDashboard> = {
  "layout-dashboard": LayoutDashboard,
  building: Building2,
  users: Users,
  "graduation-cap": GraduationCap,
  "book-open": BookOpen,
  layers: Layers,
  "calendar-check": CalendarCheck,
  wallet: Wallet,
  "clipboard-list": ClipboardList,
  "user-plus": UserPlus,
  megaphone: Megaphone,
  settings: Settings,
};

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((vals) => vals.newPassword === vals.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function AppShell({ children }: { children: ReactNode }) {
  const { user, logout, changePassword } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  if (!user) return null;

  const navItems = getNavItemsForRole(user.role);
  const workspaceTitle =
    user.role === "SUPER_ADMIN"
      ? "EduPulse SaaS Console"
      : user.tenant?.name || "Bright Future Coaching Center";

  async function handleLogout() {
    await logout();
    toast.success("Signed out successfully");
    router.replace("/login");
  }

  async function onChangePasswordSubmit(values: ChangePasswordValues) {
    try {
      await changePassword(values.currentPassword, values.newPassword);
      toast.success("Password updated successfully");
      form.reset();
      setPasswordOpen(false);
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : "Failed to update password";
      toast.error(msg);
    }
  }

  function renderNavLinks(isMobile = false) {
    return (
      <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = ICONS[item.icon];
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" &&
              item.href !== "/platform" &&
              pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => {
                if (isMobile) setMobileOpen(false);
              }}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                collapsed && !isMobile ? "justify-center px-2" : ""
              )}
              title={collapsed && !isMobile ? item.label : undefined}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0",
                  isActive ? "text-indigo-600" : "text-slate-400"
                )}
              />
              {!collapsed || isMobile ? (
                <span className="truncate">{item.label}</span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  const initials = user.name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const logoText =
    user.role === "SUPER_ADMIN"
      ? "EP"
      : user.tenant?.websiteConfig?.logoText?.trim() || "BF";
  const logoUrl =
    user.role === "SUPER_ADMIN"
      ? null
      : user.tenant?.websiteConfig?.logoUrl?.trim() || null;

  function renderLogoBadge() {
    if (logoUrl) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={workspaceTitle}
          className="h-9 w-9 shrink-0 rounded-xl object-cover border border-slate-200 bg-white"
        />
      );
    }
    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white font-bold text-sm shadow-xs">
        {logoText}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "no-print hidden lg:flex lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white transition-all duration-200 shrink-0",
          collapsed ? "lg:w-20" : "lg:w-64"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
          <Link
            href={user.role === "SUPER_ADMIN" ? "/platform" : "/dashboard"}
            className="flex items-center gap-2.5 min-w-0"
          >
            {renderLogoBadge()}
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {user.role === "SUPER_ADMIN"
                    ? "EduPulse"
                    : user.tenant?.name || "Bright Future"}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {user.role === "SUPER_ADMIN"
                    ? "Platform Admin"
                    : "Coaching Suite"}
                </p>
              </div>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderNavLinks(false)}

        <div className="border-t border-slate-100 p-3">
          <Link
            href="/"
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              collapsed ? "justify-center px-2" : ""
            )}
            title="View Public Website"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            {!collapsed ? <span>Public Website</span> : null}
          </Link>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                {renderLogoBadge()}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {workspaceTitle}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {ROLE_LABELS[user.role]}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(true)}
            <div className="border-t border-slate-100 p-3">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                Public Website
              </Link>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                  {workspaceTitle}
                </h2>
                <Badge variant="default" className="hidden sm:inline-flex">
                  {ROLE_LABELS[user.role]}
                </Badge>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Notification Interface Placeholder */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative text-slate-600"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-indigo-600" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72 p-2">
                <DropdownMenuLabel className="flex items-center justify-between">
                  <span>Notifications</span>
                  <Badge variant="secondary">Demo</Badge>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="space-y-2 px-2 py-2 text-xs text-slate-600">
                  <p className="font-medium text-slate-800">
                    System Alerts (Placeholder)
                  </p>
                  <p>
                    Real-time SMS and email notifications are planned for a
                    future commercial phase. Check the Notices module for
                    published institutional updates.
                  </p>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* User Profile Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
                    {initials || "U"}
                  </div>
                  <div className="hidden sm:block text-left">
                    <p className="max-w-32 truncate text-xs font-semibold text-slate-900">
                      {user.name}
                    </p>
                    <p className="max-w-32 truncate text-[11px] text-slate-500">
                      {user.email}
                    </p>
                  </div>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>
                  <p className="text-xs font-semibold text-slate-900">
                    {user.name}
                  </p>
                  <p className="text-[11px] font-normal text-slate-500">
                    {ROLE_LABELS[user.role]}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setProfileOpen(true)}>
                  <UserIcon className="h-4 w-4 text-slate-400" />
                  Account Profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPasswordOpen(true)}>
                  <KeyRound className="h-4 w-4 text-slate-400" />
                  Change Password
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-rose-600 focus:bg-rose-50 focus:text-rose-700"
                  onClick={() => void handleLogout()}
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Account Profile Dialog */}
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Account Profile</DialogTitle>
            <DialogDescription>
              Authenticated session details verified by the backend.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Full Name</span>
              <span className="font-medium text-slate-900">{user.name}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Email</span>
              <span className="font-medium text-slate-900">{user.email}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Role</span>
              <Badge>{ROLE_LABELS[user.role]}</Badge>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-500">Workspace</span>
              <span className="font-medium text-slate-900">
                {user.tenant ? user.tenant.name : "Platform Scope (All Tenants)"}
              </span>
            </div>
            {user.linkedStudents && user.linkedStudents.length > 0 ? (
              <div className="pt-1">
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Linked Students
                </p>
                <ul className="space-y-1">
                  {user.linkedStudents.map((ls) => (
                    <li
                      key={ls.id}
                      className="flex justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-slate-800">
                        {ls.fullName} ({ls.studentCode})
                      </span>
                      <span className="text-slate-500">{ls.relationship}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProfileOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Password Dialog */}
      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Password</DialogTitle>
            <DialogDescription>
              Update your account password. Your new password must be at least 8
              characters.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={form.handleSubmit(onChangePasswordSubmit)}
            className="mt-2 space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Current Password
              </label>
              <Input
                type="password"
                {...form.register("currentPassword")}
                placeholder="Enter current password"
              />
              {form.formState.errors.currentPassword ? (
                <p className="text-xs text-rose-600">
                  {form.formState.errors.currentPassword.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                New Password
              </label>
              <Input
                type="password"
                {...form.register("newPassword")}
                placeholder="Minimum 8 characters"
              />
              {form.formState.errors.newPassword ? (
                <p className="text-xs text-rose-600">
                  {form.formState.errors.newPassword.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700">
                Confirm New Password
              </label>
              <Input
                type="password"
                {...form.register("confirmPassword")}
                placeholder="Re-enter new password"
              />
              {form.formState.errors.confirmPassword ? (
                <p className="text-xs text-rose-600">
                  {form.formState.errors.confirmPassword.message}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPasswordOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Update Password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
