import type { UserRole } from "@/types";

export interface NavItem {
  label: string;
  href: string;
  icon:
    | "layout-dashboard"
    | "building"
    | "users"
    | "graduation-cap"
    | "book-open"
    | "layers"
    | "calendar-check"
    | "wallet"
    | "clipboard-list"
    | "user-plus"
    | "megaphone"
    | "settings";
  roles: UserRole[];
}

export const ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super Admin",
  CENTER_OWNER: "Center Owner",
  ADMIN_STAFF: "Admin / Receptionist",
  TEACHER: "Teacher",
  STUDENT: "Student",
  GUARDIAN: "Guardian",
};

export const DEMO_ACCOUNTS: Array<{
  role: UserRole;
  title: string;
  subtitle: string;
  email: string;
  scopeNote: string;
}> = [
  {
    role: "SUPER_ADMIN",
    title: "Super Admin",
    subtitle: "Platform SaaS Console",
    email: "superadmin@edupulse.demo",
    scopeNote: "Manages coaching center tenants, plans & platform analytics",
  },
  {
    role: "CENTER_OWNER",
    title: "Center Owner",
    subtitle: "Bright Future Coaching Center",
    email: "owner@brightfuture.demo",
    scopeNote: "Full institution control across academics, finance & staff",
  },
  {
    role: "ADMIN_STAFF",
    title: "Admin / Receptionist",
    subtitle: "Front Desk & Operations",
    email: "staff@brightfuture.demo",
    scopeNote: "Students, admissions, attendance & payment collection",
  },
  {
    role: "TEACHER",
    title: "Teacher",
    subtitle: "Dr. Mahmudul Hasan (Physics)",
    email: "teacher@brightfuture.demo",
    scopeNote: "Scoped to assigned batches, attendance & exam marks",
  },
  {
    role: "STUDENT",
    title: "Student",
    subtitle: "Arafat Rahman (BFCC-2026-0001)",
    email: "student@brightfuture.demo",
    scopeNote: "Personal routine, attendance, fee status & exam results",
  },
  {
    role: "GUARDIAN",
    title: "Guardian",
    subtitle: "Kamrul Hasan Rahman (2 Students)",
    email: "guardian@brightfuture.demo",
    scopeNote: "Tracks linked students' attendance, fees & results",
  },
];

export const ALL_NAV_ITEMS: NavItem[] = [
  {
    label: "Platform Overview",
    href: "/platform",
    icon: "layout-dashboard",
    roles: ["SUPER_ADMIN"],
  },
  {
    label: "Coaching Centers",
    href: "/platform/tenants",
    icon: "building",
    roles: ["SUPER_ADMIN"],
  },
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: "layout-dashboard",
    roles: ["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT", "GUARDIAN"],
  },
  {
    label: "Students",
    href: "/students",
    icon: "users",
    roles: ["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "GUARDIAN"],
  },
  {
    label: "Teachers",
    href: "/teachers",
    icon: "graduation-cap",
    roles: ["CENTER_OWNER", "ADMIN_STAFF"],
  },
  {
    label: "Courses",
    href: "/courses",
    icon: "book-open",
    roles: ["CENTER_OWNER", "ADMIN_STAFF"],
  },
  {
    label: "Batches & Routine",
    href: "/batches",
    icon: "layers",
    roles: ["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT"],
  },
  {
    label: "Attendance",
    href: "/attendance",
    icon: "calendar-check",
    roles: ["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT", "GUARDIAN"],
  },
  {
    label: "Fee Management",
    href: "/fees",
    icon: "wallet",
    roles: ["CENTER_OWNER", "ADMIN_STAFF", "STUDENT", "GUARDIAN"],
  },
  {
    label: "Exams & Results",
    href: "/exams",
    icon: "clipboard-list",
    roles: ["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT", "GUARDIAN"],
  },
  {
    label: "Admissions",
    href: "/admissions",
    icon: "user-plus",
    roles: ["CENTER_OWNER", "ADMIN_STAFF"],
  },
  {
    label: "Notices",
    href: "/notices",
    icon: "megaphone",
    roles: ["CENTER_OWNER", "ADMIN_STAFF", "TEACHER", "STUDENT", "GUARDIAN"],
  },
  {
    label: "Settings",
    href: "/settings",
    icon: "settings",
    roles: ["CENTER_OWNER"],
  },
];

export function getNavItemsForRole(role: UserRole): NavItem[] {
  return ALL_NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function getDefaultRouteForRole(role: UserRole): string {
  return role === "SUPER_ADMIN" ? "/platform" : "/dashboard";
}
