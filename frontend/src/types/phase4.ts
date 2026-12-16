export interface CourseItem {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
  durationMonths: number;
  monthlyFee: number;
  admissionFee: number;
  isActive: boolean;
  _count?: {
    batches: number;
    primaryStudents: number;
  };
}

export interface CourseDetail extends CourseItem {
  batches: Array<{
    id: string;
    code: string;
    name: string;
    scheduleDays: string;
    startTime: string;
    endTime: string;
    room: string | null;
    maxCapacity: number;
    status: string;
    teacher: { id: string; fullName: string } | null;
    _count: { studentBatches: number };
  }>;
  primaryStudents: Array<{
    id: string;
    studentCode: string;
    fullName: string;
    phone: string;
    status: string;
  }>;
}

export interface TeacherItem {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  qualification: string;
  subjects: string[];
  bio: string | null;
  joinDate: string;
  status: "ACTIVE" | "INACTIVE" | "ON_LEAVE";
  batches: Array<{
    id: string;
    code: string;
    name: string;
    course: { name: string };
    _count: { studentBatches: number };
  }>;
}

export interface TeacherDetail extends Omit<TeacherItem, "batches"> {
  batches: Array<{
    id: string;
    code: string;
    name: string;
    scheduleDays: string;
    startTime: string;
    endTime: string;
    room: string | null;
    course: { id: string; name: string; code: string };
    _count: { studentBatches: number };
  }>;
  classRoutines: Array<{
    id: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string;
    subject: string;
    room: string | null;
    batch: { id: string; name: string; code: string };
  }>;
}

export interface BatchItem {
  id: string;
  code: string;
  name: string;
  scheduleDays: string;
  startTime: string;
  endTime: string;
  room: string | null;
  maxCapacity: number;
  startDate: string;
  status: "UPCOMING" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
  course: { id: string; name: string; code: string };
  teacher: { id: string; fullName: string; employeeCode?: string } | null;
  _count: { studentBatches: number; classRoutines?: number };
}

export interface RoutineEntryItem {
  id?: string;
  dayOfWeek:
    | "SATURDAY"
    | "SUNDAY"
    | "MONDAY"
    | "TUESDAY"
    | "WEDNESDAY"
    | "THURSDAY"
    | "FRIDAY";
  startTime: string;
  endTime: string;
  subject: string;
  teacherId: string | null;
  room: string | null;
  teacher?: { id: string; fullName: string } | null;
}

export interface BatchDetail extends BatchItem {
  classRoutines: RoutineEntryItem[];
  studentBatches: Array<{
    id: string;
    enrolledAt: string;
    status: string;
    student: {
      id: string;
      studentCode: string;
      fullName: string;
      phone: string;
      guardianPhone: string;
      status: string;
    };
  }>;
}

export interface StudentItem {
  id: string;
  studentCode: string;
  fullName: string;
  phone: string;
  email: string | null;
  avatarUrl?: string | null;
  address: string | null;
  gender: "MALE" | "FEMALE" | "OTHER" | null;
  guardianName: string;
  guardianPhone: string;
  guardianRelation: string;
  status: "ACTIVE" | "INACTIVE" | "GRADUATED" | "DROPPED";
  admissionDate: string;
  primaryCourse: { id: string; name: string; code: string; monthlyFee?: number };
  studentBatches: Array<{
    id: string;
    status: string;
    batch: { id: string; name: string; code: string };
  }>;
}

export interface StudentProfileDetail extends StudentItem {
  dateOfBirth: string | null;
  studentBatches: Array<{
    id: string;
    status: string;
    enrolledAt: string;
    notes: string | null;
    batch: {
      id: string;
      name: string;
      code: string;
      scheduleDays: string;
      startTime: string;
      endTime: string;
      room: string | null;
      course: { id: string; name: string; code: string };
      teacher: { id: string; fullName: string } | null;
    };
  }>;
  guardianLinks: Array<{
    id: string;
    relationship: string;
    isPrimary: boolean;
    guardianUser: { id: string; name: string; email: string; phone: string | null };
  }>;
  attendanceSummary: {
    present: number;
    absent: number;
    late: number;
    total: number;
    rate: number;
    recentRecords: Array<{
      id: string;
      date: string;
      status: "PRESENT" | "ABSENT" | "LATE";
      remarks: string | null;
      batch: { id: string; name: string; code: string };
    }>;
  };
  feeSummary: {
    totalBilled: number;
    totalPaid: number;
    totalDue: number;
    records: Array<{
      id: string;
      billingMonth: number;
      billingYear: number;
      amountDue: number;
      discountAmount: number;
      amountPaid: number;
      status: string;
      course: { id: string; name: string; code: string };
    }>;
  } | null;
  examinationPlaceholder: {
    recordedResultsCount: number;
    note: string;
  };
  recentExamResults?: Array<{
    id: string;
    examinationId: string;
    title: string;
    subject: string;
    examType: string;
    examDate: string;
    marksObtained: number;
    totalMarks: number;
    percentage: number;
    grade: string;
    isPassed: boolean;
    rank: number | null;
    status: string;
  }>;
}

export interface AttendanceSheetData {
  batch: {
    id: string;
    code: string;
    name: string;
    scheduleDays: string;
    startTime: string;
    endTime: string;
    course: { name: string };
  };
  date: string;
  summary: {
    enrolledCount: number;
    markedCount: number;
    present: number;
    absent: number;
    late: number;
  };
  rows: Array<{
    studentId: string;
    studentCode: string;
    fullName: string;
    phone: string;
    studentStatus: string;
    attendanceId: string | null;
    status: "PRESENT" | "ABSENT" | "LATE" | null;
    remarks: string;
  }>;
}

export interface FeeRecordItem {
  id: string;
  billingMonth: number;
  billingYear: number;
  amountDue: number;
  discountAmount: number;
  amountPaid: number;
  netDue: number;
  remainingDue: number;
  dueDate: string;
  status: "UNPAID" | "PARTIAL" | "PAID" | "WAIVED";
  notes: string | null;
  student: { id: string; studentCode: string; fullName: string; phone: string };
  course: { id: string; code: string; name: string };
  feePayments: Array<{
    id: string;
    receiptNumber: string;
    entryType: "PAYMENT" | "REVERSAL" | "ADJUSTMENT";
    direction: "CREDIT" | "DEBIT";
    amount: number;
    paymentMethod: "CASH" | "BKASH" | "NAGAD" | "BANK_TRANSFER";
    paidAt: string;
  }>;
}

export interface FeePaymentItem {
  id: string;
  receiptNumber: string;
  entryType: "PAYMENT" | "REVERSAL" | "ADJUSTMENT";
  direction: "CREDIT" | "DEBIT";
  amount: number;
  paymentMethod: "CASH" | "BKASH" | "NAGAD" | "BANK_TRANSFER";
  transactionRef: string | null;
  paidAt: string;
  notes: string | null;
  student: { id: string; studentCode: string; fullName: string; phone: string };
  feeRecord: {
    id: string;
    billingMonth: number;
    billingYear: number;
    course: { name: string; code: string };
  };
  recordedBy: { id: string; name: string } | null;
  reversals: Array<{ id: string; amount: number; receiptNumber: string }>;
}

export interface NoticeItem {
  id: string;
  title: string;
  content: string;
  category: "GENERAL" | "ACADEMIC" | "EXAM" | "FEE" | "HOLIDAY" | "ADMISSION";
  targetAudience: "ALL" | "STUDENTS" | "TEACHERS" | "GUARDIANS";
  isPublished: boolean;
  isPinned: boolean;
  publishedAt: string | null;
  createdAt: string;
  author: { id: string; name: string; role: string } | null;
}

export interface InstitutionSettings {
  id: string;
  name: string;
  slug: string;
  customDomain: string | null;
  tagline: string | null;
  phone: string | null;
  email: string | null;
  avatarUrl?: string | null;
  address: string | null;
  subscriptionPlan: string;
  isActive: boolean;
  websiteConfig: {
    logoUrl?: string | null;
    logoText?: string;
    establishedYear?: number;
    academicSession?: string;
    defaultFeeDueDay?: number;
    receiptPrefix?: string;
    officeHours?: string;
    heroHeadline?: string;
    heroSubheadline?: string;
    socialLinks?: {
      facebook?: string;
      youtube?: string;
    };
  } | null;
}

export interface AdmissionOverview {
  totalEnquiries: number;
  totalApplications: number;
  pendingApplications: number;
  pendingReviewOnly: number;
  underReviewApplications: number;
  approvedApplications: number;
  rejectedApplications: number;
  successfulAdmissions: number;
  enquiryByStatus: Record<string, number>;
  applicationByStatus: Record<string, number>;
}

export interface AdmissionInquiryItem {
  id: string;
  applicantName: string;
  phone: string;
  email: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  interestedCourseId: string | null;
  source: "WEBSITE" | "WALK_IN" | "PHONE" | "FACEBOOK" | "REFERRAL";
  status: "NEW" | "CONTACTED" | "INTERESTED" | "ENROLLED" | "NOT_INTERESTED";
  followUpNotes: string | null;
  nextFollowUpDate: string | null;
  convertedStudentId: string | null;
  createdAt: string;
  interestedCourse: { id: string; name: string; code: string } | null;
  convertedStudent: {
    id: string;
    studentCode: string;
    fullName: string;
  } | null;
  assignedTo: { id: string; name: string } | null;
  applications: Array<{
    id: string;
    applicationRef: string;
    status: "PENDING" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "ADMITTED";
  }>;
}

export interface AdmissionApplicationItem {
  id: string;
  applicationRef: string;
  inquiryId: string | null;
  applicantName: string;
  phone: string;
  email: string | null;
  address: string | null;
  gender: "MALE" | "FEMALE" | "OTHER" | null;
  dateOfBirth: string | null;
  guardianName: string;
  guardianPhone: string;
  guardianRelation: string;
  courseId: string;
  preferredBatchId: string | null;
  status: "PENDING" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "ADMITTED";
  decisionNotes: string | null;
  reviewedAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  admittedAt: string | null;
  convertedStudentId: string | null;
  createdAt: string;
  course: {
    id: string;
    name: string;
    code: string;
    admissionFee: number;
    monthlyFee: number;
  };
  preferredBatch: {
    id: string;
    name: string;
    code: string;
    maxCapacity: number;
  } | null;
  reviewedBy: { id: string; name: string } | null;
  convertedStudent: {
    id: string;
    studentCode: string;
    fullName: string;
  } | null;
}

export interface ExamItem {
  id: string;
  title: string;
  examType: "WEEKLY" | "MONTHLY" | "MODEL_TEST" | "FINAL";
  subject: string;
  courseId: string;
  batchId: string;
  examDate: string;
  durationMinutes: number | null;
  totalMarks: number;
  passMarks: number;
  status: "SCHEDULED" | "ONGOING" | "COMPLETED" | "PUBLISHED";
  description: string | null;
  course: { id: string; name: string; code: string };
  batch: {
    id: string;
    name: string;
    code: string;
    _count: { studentBatches: number };
  };
  _count: { examResults: number };
}

export interface ExamMarksSheetData {
  exam: {
    id: string;
    title: string;
    examType: string;
    subject: string;
    examDate: string;
    durationMinutes: number | null;
    totalMarks: number;
    passMarks: number;
    status: "SCHEDULED" | "ONGOING" | "COMPLETED" | "PUBLISHED";
    course: { id: string; name: string; code: string };
    batch: { id: string; name: string; code: string };
  };
  rows: Array<{
    resultId: string | null;
    studentId: string;
    studentCode: string;
    fullName: string;
    marksObtained: number | null;
    percentage: number | null;
    grade: string | null;
    isPassed: boolean | null;
    rank: number | null;
    remarks: string | null;
  }>;
}

export interface ExamMeritListData {
  exam: {
    id: string;
    title: string;
    examType: string;
    subject: string;
    examDate: string;
    durationMinutes: number | null;
    totalMarks: number;
    passMarks: number;
    status: "SCHEDULED" | "ONGOING" | "COMPLETED" | "PUBLISHED";
    course: { id: string; name: string; code: string };
    batch: { id: string; name: string; code: string };
  };
  statistics: {
    totalAppeared: number;
    passedCount: number;
    failedCount: number;
    passRate: number;
    highestMarks: number;
    averageMarks: number;
  };
  meritList: Array<{
    id: string;
    rank: number | null;
    studentId: string;
    studentCode: string;
    fullName: string;
    marksObtained: number;
    totalMarks: number;
    percentage: number;
    grade: string;
    isPassed: boolean;
    remarks: string | null;
  }>;
}

export interface StudentExamResultItem {
  id: string;
  studentId: string;
  student: { id: string; studentCode: string; fullName: string };
  examinationId: string;
  examination: {
    id: string;
    title: string;
    examType: string;
    subject: string;
    examDate: string;
    totalMarks: number;
    passMarks: number;
    status: string;
    course: { id: string; name: string; code: string };
    batch: { id: string; name: string; code: string };
  };
  marksObtained: number;
  percentage: number;
  grade: string;
  isPassed: boolean;
  rank: number | null;
  remarks: string | null;
}
