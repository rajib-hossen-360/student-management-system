export type UserRole =
  | "SUPER_ADMIN"
  | "CENTER_OWNER"
  | "ADMIN_STAFF"
  | "TEACHER"
  | "STUDENT"
  | "GUARDIAN";

export type SubscriptionPlan = "STARTER" | "PROFESSIONAL" | "COMPLETE";

export interface TenantSummary {
  id: string;
  name: string;
  slug: string;
  subscriptionPlan?: SubscriptionPlan;
  isActive?: boolean;
  websiteConfig?: {
    logoUrl?: string | null;
    logoText?: string;
    defaultFeeDueDay?: number;
    receiptPrefix?: string;
  } | null;
}

export interface AuthUser {
  id: string;
  tenantId: string | null;
  name: string;
  email: string;
  role: UserRole;
  phone?: string | null;
  avatarUrl?: string | null;
  teacherId?: string | null;
  studentId?: string | null;
  tenant: TenantSummary | null;
  linkedStudents?: Array<{
    id: string;
    studentCode: string;
    fullName: string;
    relationship: string;
  }>;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface PlatformOverviewResponse {
  summary: {
    totalCoachingCenters: number;
    activeCoachingCenters: number;
    inactiveCoachingCenters: number;
    totalManagedStudents: number;
    totalManagedTeachers: number;
    totalManagedBatches: number;
  };
  subscriptionBreakdown: Array<{
    plan: SubscriptionPlan;
    count: number;
  }>;
  tenants: Array<{
    id: string;
    name: string;
    slug: string;
    subscriptionPlan: SubscriptionPlan;
    isActive: boolean;
    createdAt: string;
    counts: {
      students: number;
      teachers: number;
      batches: number;
      courses: number;
      users: number;
    };
  }>;
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
    user: { name: string; role: UserRole } | null;
  }>;
}

export interface PlatformTenantItem {
  id: string;
  name: string;
  slug: string;
  customDomain: string | null;
  tagline: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  subscriptionPlan: SubscriptionPlan;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  counts: {
    students: number;
    teachers: number;
    batches: number;
    courses: number;
    users: number;
  };
}

export interface AttendanceChartPoint {
  date: string;
  label: string;
  present: number;
  absent: number;
  late: number;
  total: number;
  rate: number;
}

export interface RevenueChartPoint {
  label: string;
  billed: number;
  collected: number;
  due: number;
}

export interface AdminDashboardData {
  role: "CENTER_OWNER" | "ADMIN_STAFF";
  tenant: TenantSummary | null;
  kpis: {
    totalStudents: number;
    activeStudents: number;
    totalTeachers: number;
    activeTeachers: number;
    totalBatches: number;
    activeBatches: number;
    todayAttendance: {
      date: string;
      present: number;
      absent: number;
      late: number;
      total: number;
      rate: number;
      latestSession: AttendanceChartPoint | null;
    };
    monthlyFeeCollection: {
      monthLabel: string;
      collected: number;
      billed: number;
    };
    outstandingDueFees: {
      amount: number;
      unpaidRecordCount: number;
    };
    pendingInquiriesCount: number;
    publishedNoticesCount: number;
  };
  charts: {
    attendanceOverview: AttendanceChartPoint[];
    monthlyRevenueOverview: RevenueChartPoint[];
  };
  recentAdmissions: {
    inquiries: Array<{
      id: string;
      applicantName: string;
      phone: string;
      source: string;
      status: string;
      createdAt: string;
      interestedCourse: { name: string } | null;
    }>;
    enrolledStudents: Array<{
      id: string;
      studentCode: string;
      fullName: string;
      status: string;
      admissionDate: string;
      primaryCourse: { name: string };
    }>;
  };
  recentActivities: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
    user: { name: string; role: UserRole } | null;
  }>;
}

export interface TeacherDashboardData {
  role: "TEACHER";
  tenant: TenantSummary | null;
  kpis: {
    assignedBatches: number;
    assignedStudents: number;
    weeklyClasses: number;
    upcomingExams: number;
  };
  assignedBatches: Array<{
    id: string;
    code: string;
    name: string;
    courseName: string;
    scheduleDays: string;
    startTime: string;
    endTime: string;
    room: string | null;
    studentCount: number;
  }>;
  routine: Array<{
    id: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    subject: string;
    room: string | null;
    batchName: string;
  }>;
  charts: {
    attendanceOverview: AttendanceChartPoint[];
  };
  examinations: Array<{
    id: string;
    title: string;
    subject: string;
    batchName: string;
    examDate: string;
    status: string;
    resultCount: number;
  }>;
  notices: Array<{
    id: string;
    title: string;
    category: string;
    publishedAt: string | null;
    isPinned: boolean;
  }>;
}

export interface StudentPortalSummary {
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    status: string;
    primaryCourseName: string;
  };
  batches: Array<{
    id: string;
    name: string;
    code: string;
    courseName: string;
    scheduleDays: string;
    startTime: string;
    endTime: string;
    room: string | null;
    routines: Array<{
      id: string;
      dayOfWeek: string;
      startTime: string;
      endTime: string;
      subject: string;
      room: string | null;
    }>;
  }>;
  attendanceSummary: {
    present: number;
    absent: number;
    late: number;
    total: number;
    rate: number;
  };
  feeSummary: {
    totalBilled: number;
    totalPaid: number;
    totalDue: number;
    recentRecords: Array<{
      id: string;
      courseName: string;
      billingMonth: number;
      billingYear: number;
      amountDue: number;
      amountPaid: number;
      status: string;
    }>;
  };
  examResults: Array<{
    id: string;
    title: string;
    subject: string;
    examDate: string;
    marksObtained: number;
    totalMarks: number;
    percentage: number;
    grade: string;
    rank: number | null;
    isPassed: boolean;
  }>;
}

export interface StudentDashboardData {
  role: "STUDENT";
  tenant: TenantSummary | null;
  profile: StudentPortalSummary | null;
  notices: Array<{
    id: string;
    title: string;
    category: string;
    publishedAt: string | null;
    isPinned: boolean;
  }>;
}

export interface GuardianDashboardData {
  role: "GUARDIAN";
  tenant: TenantSummary | null;
  summary: {
    linkedStudentsCount: number;
    combinedDueFees: number;
  };
  selectedStudentId?: string | null;
  selectedStudent?: StudentPortalSummary | null;
  linkedStudents: StudentPortalSummary[];
  notices: Array<{
    id: string;
    title: string;
    category: string;
    publishedAt: string | null;
    isPinned: boolean;
  }>;
}

export type DashboardOverviewResponse =
  | AdminDashboardData
  | TeacherDashboardData
  | StudentDashboardData
  | GuardianDashboardData;
