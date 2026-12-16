import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import {
  AttendanceStatus,
  BatchStatus,
  DayOfWeek,
  EnrollmentStatus,
  ExamStatus,
  ExamType,
  FeeLedgerDirection,
  FeePaymentEntryType,
  FeeStatus,
  Gender,
  InquirySource,
  LeadStatus,
  NoticeAudience,
  NoticeCategory,
  PaymentMethod,
  PrismaClient,
  StudentStatus,
  SubscriptionPlan,
  TeacherStatus,
  UserRole,
} from "../src/generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required to run seed");
}

const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || "Demo@2026!";

function utcDate(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

function computeGrade(percentage: number): string {
  if (percentage >= 80) return "A+";
  if (percentage >= 70) return "A";
  if (percentage >= 60) return "A-";
  if (percentage >= 50) return "B";
  if (percentage >= 40) return "C";
  if (percentage >= 33) return "D";
  return "F";
}

async function main() {
  console.log("Seeding Bright Future Coaching Center demo database...");
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 1. Platform-level Super Admin (tenantId MUST be null)
  const superAdmin = await prisma.user.upsert({
    where: { email: "superadmin@edupulse.demo" },
    update: {
      name: "Platform Super Admin",
      role: UserRole.SUPER_ADMIN,
      tenantId: null,
      isActive: true,
    },
    create: {
      tenantId: null,
      name: "Platform Super Admin",
      email: "superadmin@edupulse.demo",
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      phone: "+8801700000001",
      isActive: true,
    },
  });

  // 2. Demo Tenant: Bright Future Coaching Center
  const tenant = await prisma.tenant.upsert({
    where: { slug: "bright-future" },
    update: {
      name: "Bright Future Coaching Center",
      tagline: "Shaping Academic Excellence & Competitive Success Since 2018",
      phone: "+880 1711-223344",
      email: "info@brightfuture.demo",
      address: "House 42, Road 7, Dhanmondi, Dhaka 1205",
      subscriptionPlan: SubscriptionPlan.COMPLETE,
      isActive: true,
      websiteConfig: {
        establishedYear: 2018,
        studentsMentored: "2,400+",
        passRate: "98.4%",
        universityPlacements: "410+",
        heroHeadline: "Empowering Students for SSC, HSC & University Admission Success",
        heroSubheadline:
          "Structured batches, experienced faculty, regular model tests, and transparent progress tracking for students and guardians.",
        socialLinks: {
          facebook: "https://facebook.com/brightfuture.demo",
          youtube: "https://youtube.com/@brightfuturedemo",
        },
        officeHours: "Saturday – Thursday, 8:00 AM – 8:00 PM",
      },
    },
    create: {
      name: "Bright Future Coaching Center",
      slug: "bright-future",
      tagline: "Shaping Academic Excellence & Competitive Success Since 2018",
      phone: "+880 1711-223344",
      email: "info@brightfuture.demo",
      address: "House 42, Road 7, Dhanmondi, Dhaka 1205",
      subscriptionPlan: SubscriptionPlan.COMPLETE,
      isActive: true,
      websiteConfig: {
        establishedYear: 2018,
        studentsMentored: "2,400+",
        passRate: "98.4%",
        universityPlacements: "410+",
        heroHeadline: "Empowering Students for SSC, HSC & University Admission Success",
        heroSubheadline:
          "Structured batches, experienced faculty, regular model tests, and transparent progress tracking for students and guardians.",
        socialLinks: {
          facebook: "https://facebook.com/brightfuture.demo",
          youtube: "https://youtube.com/@brightfuturedemo",
        },
        officeHours: "Saturday – Thursday, 8:00 AM – 8:00 PM",
      },
    },
  });

  // 3. Tenant-scoped Demo Users (5 roles inside Bright Future Coaching Center)
  const ownerUser = await prisma.user.upsert({
    where: { email: "owner@brightfuture.demo" },
    update: { tenantId: tenant.id, role: UserRole.CENTER_OWNER, isActive: true },
    create: {
      tenantId: tenant.id,
      name: "Md. Tariqul Islam",
      email: "owner@brightfuture.demo",
      passwordHash,
      role: UserRole.CENTER_OWNER,
      phone: "+8801711223344",
    },
  });

  const staffUser = await prisma.user.upsert({
    where: { email: "staff@brightfuture.demo" },
    update: { tenantId: tenant.id, role: UserRole.ADMIN_STAFF, isActive: true },
    create: {
      tenantId: tenant.id,
      name: "Nusrat Jahan Mim",
      email: "staff@brightfuture.demo",
      passwordHash,
      role: UserRole.ADMIN_STAFF,
      phone: "+8801711223345",
    },
  });

  const teacherUser = await prisma.user.upsert({
    where: { email: "teacher@brightfuture.demo" },
    update: { tenantId: tenant.id, role: UserRole.TEACHER, isActive: true },
    create: {
      tenantId: tenant.id,
      name: "Dr. Mahmudul Hasan",
      email: "teacher@brightfuture.demo",
      passwordHash,
      role: UserRole.TEACHER,
      phone: "+8801712000101",
    },
  });

  const studentUser = await prisma.user.upsert({
    where: { email: "student@brightfuture.demo" },
    update: { tenantId: tenant.id, role: UserRole.STUDENT, isActive: true },
    create: {
      tenantId: tenant.id,
      name: "Arafat Rahman",
      email: "student@brightfuture.demo",
      passwordHash,
      role: UserRole.STUDENT,
      phone: "+8801815000001",
    },
  });

  const guardianUser = await prisma.user.upsert({
    where: { email: "guardian@brightfuture.demo" },
    update: { tenantId: tenant.id, role: UserRole.GUARDIAN, isActive: true },
    create: {
      tenantId: tenant.id,
      name: "Kamrul Hasan Rahman",
      email: "guardian@brightfuture.demo",
      passwordHash,
      role: UserRole.GUARDIAN,
      phone: "+8801715000001",
    },
  });

  // 4. Courses (3 Courses)
  const courseData = [
    {
      code: "SSC-SCI-2026",
      name: "SSC Science Complete",
      category: "Academic (Class 9–10)",
      description:
        "Comprehensive board preparation covering Physics, Chemistry, Higher Math, General Math, and Biology with weekly chapter tests.",
      durationMonths: 10,
      monthlyFee: 2500,
      admissionFee: 1500,
    },
    {
      code: "HSC-SCI-2026",
      name: "HSC Science Intensive",
      category: "Academic (Class 11–12)",
      description:
        "Concept-driven HSC Science program featuring CQ & MCQ mastery, practical guidance, and monthly full-syllabus model tests.",
      durationMonths: 12,
      monthlyFee: 3200,
      admissionFee: 2000,
    },
    {
      code: "UNI-ADM-2026",
      name: "University Admission Batch",
      category: "Competitive Admission",
      description:
        "Targeted preparation for DU 'Ka', BUET, and Medical admission tracks with daily speed drills and national merit ranking.",
      durationMonths: 6,
      monthlyFee: 4000,
      admissionFee: 2500,
    },
  ];

  const courses: Array<Awaited<ReturnType<typeof prisma.course.upsert>>> = [];
  for (const c of courseData) {
    const course = await prisma.course.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: c.code } },
      update: { ...c, isActive: true, deletedAt: null },
      create: { tenantId: tenant.id, ...c },
    });
    courses.push(course);
  }
  const [sscCourse, hscCourse, uniCourse] = courses as [
    (typeof courses)[number],
    (typeof courses)[number],
    (typeof courses)[number],
  ];

  // 5. Teachers (8 Teachers)
  const teacherData = [
    {
      employeeCode: "TCH-001",
      userId: teacherUser.id,
      fullName: "Dr. Mahmudul Hasan",
      phone: "+8801712000101",
      email: "teacher@brightfuture.demo",
      qualification: "PhD in Physics, University of Dhaka",
      subjects: ["Physics", "Mechanics"],
      bio: "12 years of teaching HSC & Engineering admission Physics with conceptual problem-solving methodology.",
      joinDate: utcDate(2019, 1, 15),
      status: TeacherStatus.ACTIVE,
    },
    {
      employeeCode: "TCH-002",
      userId: null,
      fullName: "Farhana Yasmin",
      phone: "+8801712000102",
      email: "farhana.chem@brightfuture.demo",
      qualification: "M.Sc. in Chemistry, BUET",
      subjects: ["Chemistry", "Organic Chemistry"],
      bio: "Specializes in Organic Chemistry mechanisms and quantitative analysis for HSC and Medical aspirants.",
      joinDate: utcDate(2020, 3, 1),
      status: TeacherStatus.ACTIVE,
    },
    {
      employeeCode: "TCH-003",
      userId: null,
      fullName: "Tanvir Ahmed Chowdhury",
      phone: "+8801712000103",
      email: "tanvir.math@brightfuture.demo",
      qualification: "B.Sc. in CSE, BUET",
      subjects: ["Higher Math", "General Math"],
      bio: "Known for fast problem-solving techniques in calculus, vectors, and competitive math.",
      joinDate: utcDate(2019, 7, 10),
      status: TeacherStatus.ACTIVE,
    },
    {
      employeeCode: "TCH-004",
      userId: null,
      fullName: "Dr. Samira Kabir",
      phone: "+8801712000104",
      email: "samira.bio@brightfuture.demo",
      qualification: "MBBS, Dhaka Medical College",
      subjects: ["Biology", "Botany", "Zoology"],
      bio: "Guides SSC, HSC, and Medical admission students through visual memory maps and MCQ precision.",
      joinDate: utcDate(2021, 2, 1),
      status: TeacherStatus.ACTIVE,
    },
    {
      employeeCode: "TCH-005",
      userId: null,
      fullName: "Rafiqul Islam",
      phone: "+8801712000105",
      email: "rafiq.eng@brightfuture.demo",
      qualification: "M.A. in English, Jahangirnagar University",
      subjects: ["English", "Grammar & Composition"],
      bio: "Focuses on board exam writing excellence and university admission English.",
      joinDate: utcDate(2020, 9, 5),
      status: TeacherStatus.ACTIVE,
    },
    {
      employeeCode: "TCH-006",
      userId: null,
      fullName: "Sadia Afrin",
      phone: "+8801712000106",
      email: "sadia.ict@brightfuture.demo",
      qualification: "M.Sc. in IIT, University of Dhaka",
      subjects: ["ICT", "Programming Basics"],
      bio: "Makes logic gates, number systems, and HTML/C programming intuitive for HSC learners.",
      joinDate: utcDate(2022, 1, 12),
      status: TeacherStatus.ACTIVE,
    },
    {
      employeeCode: "TCH-007",
      userId: null,
      fullName: "Kamruzzaman Sohel",
      phone: "+8801712000107",
      email: "sohel.phy@brightfuture.demo",
      qualification: "M.Sc. in Applied Physics, DU",
      subjects: ["Physics", "General Science"],
      bio: "Dedicated SSC foundation mentor helping Class 9–10 students build strong fundamentals.",
      joinDate: utcDate(2021, 6, 18),
      status: TeacherStatus.ACTIVE,
    },
    {
      employeeCode: "TCH-008",
      userId: null,
      fullName: "Mehedi Hasan Rony",
      phone: "+8801712000108",
      email: "mehedi.math@brightfuture.demo",
      qualification: "M.Sc. in Mathematics, Jagannath University",
      subjects: ["General Math", "Higher Math"],
      bio: "Specializes in SSC board question pattern practice and geometry.",
      joinDate: utcDate(2023, 4, 1),
      status: TeacherStatus.ON_LEAVE,
    },
  ];

  const teachers: Array<Awaited<ReturnType<typeof prisma.teacher.upsert>>> = [];
  for (const t of teacherData) {
    const teacher = await prisma.teacher.upsert({
      where: { tenantId_employeeCode: { tenantId: tenant.id, employeeCode: t.employeeCode } },
      update: { ...t, deletedAt: null },
      create: { tenantId: tenant.id, ...t },
    });
    teachers.push(teacher);
  }

  // 6. Batches (5 Batches across 3 Courses) + Class Routines
  const batchDefinitions = [
    {
      code: "SSC-MOR-A",
      name: "SSC Science Morning A",
      courseId: sscCourse.id,
      teacherId: teachers[6]!.id,
      scheduleDays: "Sat, Mon, Wed",
      startTime: "08:30",
      endTime: "10:30",
      room: "Room 101",
      maxCapacity: 25,
      startDate: utcDate(2026, 1, 10),
      status: BatchStatus.ACTIVE,
    },
    {
      code: "SSC-AFT-B",
      name: "SSC Science Afternoon B",
      courseId: sscCourse.id,
      teacherId: teachers[2]!.id,
      scheduleDays: "Sun, Tue, Thu",
      startTime: "15:00",
      endTime: "17:00",
      room: "Room 102",
      maxCapacity: 25,
      startDate: utcDate(2026, 1, 12),
      status: BatchStatus.ACTIVE,
    },
    {
      code: "HSC-MOR-A",
      name: "HSC Science Morning A",
      courseId: hscCourse.id,
      teacherId: teachers[0]!.id,
      scheduleDays: "Sat, Mon, Wed",
      startTime: "10:45",
      endTime: "12:45",
      room: "Room 201",
      maxCapacity: 25,
      startDate: utcDate(2026, 1, 15),
      status: BatchStatus.ACTIVE,
    },
    {
      code: "HSC-EVE-B",
      name: "HSC Science Evening B",
      courseId: hscCourse.id,
      teacherId: teachers[1]!.id,
      scheduleDays: "Sun, Tue, Thu",
      startTime: "17:15",
      endTime: "19:15",
      room: "Room 202",
      maxCapacity: 25,
      startDate: utcDate(2026, 2, 1),
      status: BatchStatus.ACTIVE,
    },
    {
      code: "UNI-KA-01",
      name: "DU Ka & Engineering Prep",
      courseId: uniCourse.id,
      teacherId: teachers[0]!.id,
      scheduleDays: "Sat, Sun, Tue, Thu",
      startTime: "14:00",
      endTime: "16:30",
      room: "Auditorium 301",
      maxCapacity: 30,
      startDate: utcDate(2026, 3, 1),
      status: BatchStatus.ACTIVE,
    },
  ];

  const batches: Array<Awaited<ReturnType<typeof prisma.batch.upsert>>> = [];
  for (const b of batchDefinitions) {
    const batch = await prisma.batch.upsert({
      where: { tenantId_code: { tenantId: tenant.id, code: b.code } },
      update: { ...b, deletedAt: null },
      create: { tenantId: tenant.id, ...b },
    });
    batches.push(batch);
  }

  // Class Routines (ensure idempotency by checking existing count per batch)
  const routineMap: Array<{
    batchIdx: number;
    entries: Array<{
      dayOfWeek: DayOfWeek;
      startTime: string;
      endTime: string;
      subject: string;
      teacherIdx: number;
      room: string;
    }>;
  }> = [
    {
      batchIdx: 0,
      entries: [
        { dayOfWeek: DayOfWeek.SATURDAY, startTime: "08:30", endTime: "09:30", subject: "Physics", teacherIdx: 6, room: "Room 101" },
        { dayOfWeek: DayOfWeek.SATURDAY, startTime: "09:30", endTime: "10:30", subject: "General Math", teacherIdx: 2, room: "Room 101" },
        { dayOfWeek: DayOfWeek.MONDAY, startTime: "08:30", endTime: "09:30", subject: "Chemistry", teacherIdx: 1, room: "Room 101" },
        { dayOfWeek: DayOfWeek.WEDNESDAY, startTime: "08:30", endTime: "10:30", subject: "Higher Math", teacherIdx: 2, room: "Room 101" },
      ],
    },
    {
      batchIdx: 1,
      entries: [
        { dayOfWeek: DayOfWeek.SUNDAY, startTime: "15:00", endTime: "16:00", subject: "Higher Math", teacherIdx: 2, room: "Room 102" },
        { dayOfWeek: DayOfWeek.TUESDAY, startTime: "15:00", endTime: "16:00", subject: "Biology", teacherIdx: 3, room: "Room 102" },
        { dayOfWeek: DayOfWeek.THURSDAY, startTime: "15:00", endTime: "17:00", subject: "English & Physics", teacherIdx: 4, room: "Room 102" },
      ],
    },
    {
      batchIdx: 2,
      entries: [
        { dayOfWeek: DayOfWeek.SATURDAY, startTime: "10:45", endTime: "11:45", subject: "Physics", teacherIdx: 0, room: "Room 201" },
        { dayOfWeek: DayOfWeek.MONDAY, startTime: "10:45", endTime: "11:45", subject: "Chemistry", teacherIdx: 1, room: "Room 201" },
        { dayOfWeek: DayOfWeek.WEDNESDAY, startTime: "10:45", endTime: "12:45", subject: "Higher Math & ICT", teacherIdx: 5, room: "Room 201" },
      ],
    },
    {
      batchIdx: 3,
      entries: [
        { dayOfWeek: DayOfWeek.SUNDAY, startTime: "17:15", endTime: "18:15", subject: "Chemistry", teacherIdx: 1, room: "Room 202" },
        { dayOfWeek: DayOfWeek.TUESDAY, startTime: "17:15", endTime: "18:15", subject: "Biology", teacherIdx: 3, room: "Room 202" },
        { dayOfWeek: DayOfWeek.THURSDAY, startTime: "17:15", endTime: "19:15", subject: "Physics", teacherIdx: 0, room: "Room 202" },
      ],
    },
    {
      batchIdx: 4,
      entries: [
        { dayOfWeek: DayOfWeek.SATURDAY, startTime: "14:00", endTime: "15:15", subject: "Admission Physics", teacherIdx: 0, room: "Auditorium 301" },
        { dayOfWeek: DayOfWeek.SUNDAY, startTime: "14:00", endTime: "15:15", subject: "Admission Math", teacherIdx: 2, room: "Auditorium 301" },
        { dayOfWeek: DayOfWeek.TUESDAY, startTime: "14:00", endTime: "15:15", subject: "Admission Chemistry", teacherIdx: 1, room: "Auditorium 301" },
        { dayOfWeek: DayOfWeek.THURSDAY, startTime: "14:00", endTime: "16:30", subject: "Weekly Model Test & Review", teacherIdx: 0, room: "Auditorium 301" },
      ],
    },
  ];

  for (const rm of routineMap) {
    const batch = batches[rm.batchIdx]!;
    const existingRoutineCount = await prisma.classRoutine.count({
      where: { tenantId: tenant.id, batchId: batch.id },
    });
    if (existingRoutineCount === 0) {
      await prisma.classRoutine.createMany({
        data: rm.entries.map((e) => ({
          tenantId: tenant.id,
          batchId: batch.id,
          teacherId: teachers[e.teacherIdx]!.id,
          dayOfWeek: e.dayOfWeek,
          startTime: e.startTime,
          endTime: e.endTime,
          subject: e.subject,
          room: e.room,
        })),
      });
    }
  }

  // 7. Students (50 Fictional Students across 5 batches)
  const firstNames = [
    "Arafat", "Nadia", "Zayed", "Tasnim", "Mahir", "Sumaiya", "Rakin", "Maliha", "Tahmid", "Fariha",
    "Siam", "Nafisa", "Imran", "Fabiha", "Shafqat", "Lamisa", "Abrar", "Raisa", "Ishrak", "Tuba",
    "Nabil", "Anika", "Fahim", "Sanjida", "Tanjim", "Humayra", "Yasin", "Noshin", "Adib", "Meher",
    "Riyad", "Sadia", "Jawad", "Bushra", "Saad", "Tabassum", "Farhan", "Zarin", "Ashfaq", "Mehnaz",
    "Ovi", "Priota", "Shakib", "Ritu", "Kazi", "Nabila", "Tarek", "Afifa", "Hasib", "Proma",
  ];
  const lastNames = [
    "Rahman", "Islam", "Hossain", "Akter", "Chowdhury", "Karim", "Ahmed", "Siddiqui", "Khan", "Bhuiyan",
  ];
  const guardianFirst = [
    "Kamrul", "Shafiqul", "Mizanur", "Rokeya", "Abdur", "Nasima", "Shahidul", "Rehana", "Ferdous", "Monira",
  ];
  const areas = [
    "Dhanmondi", "Mohammadpur", "Mirpur", "Uttara", "Banani", "Kalabagan", "Lalmatia", "Panthapath", "Green Road", "Bashundhara",
  ];

  const students: Array<Awaited<ReturnType<typeof prisma.student.upsert>>> = [];
  for (let i = 0; i < 50; i++) {
    const seq = String(i + 1).padStart(4, "0");
    const studentCode = `BFCC-2026-${seq}`;
    const fullName =
      i === 0
        ? "Arafat Rahman"
        : `${firstNames[i]!} ${lastNames[i % lastNames.length]!}`;
    const batchIdx = Math.floor(i / 10); // 10 students per batch
    const primaryBatch = batches[batchIdx]!;
    const primaryCourseId = primaryBatch.courseId;
    const isFemale = i % 2 === 1;
    const guardianName =
      i === 0 || i === 1
        ? "Kamrul Hasan Rahman"
        : `${guardianFirst[i % guardianFirst.length]!} ${lastNames[i % lastNames.length]!}`;
    const guardianPhone =
      i === 0 || i === 1
        ? "+8801715000001"
        : `+8801715${String(100000 + i).slice(0, 6)}`;

    const status =
      i === 48 ? StudentStatus.INACTIVE : i === 49 ? StudentStatus.GRADUATED : StudentStatus.ACTIVE;

    const student = await prisma.student.upsert({
      where: { tenantId_studentCode: { tenantId: tenant.id, studentCode } },
      update: {
        userId: i === 0 ? studentUser.id : null,
        fullName,
        primaryCourseId,
        status,
        deletedAt: null,
      },
      create: {
        tenantId: tenant.id,
        userId: i === 0 ? studentUser.id : null,
        studentCode,
        fullName,
        phone: `+8801815${String(100000 + i).slice(0, 6)}`,
        email: i === 0 ? "student@brightfuture.demo" : `student${i + 1}@brightfuture.demo`,
        address: `Road ${(i % 15) + 1}, ${areas[i % areas.length]!}, Dhaka`,
        dateOfBirth: utcDate(2007 + (i % 4), (i % 12) + 1, (i % 27) + 1),
        gender: isFemale ? Gender.FEMALE : Gender.MALE,
        guardianName,
        guardianPhone,
        guardianRelation: i === 0 || i === 1 ? "Father" : i % 3 === 0 ? "Mother" : "Father",
        admissionDate: utcDate(2026, 1 + (i % 3), (i % 20) + 1),
        primaryCourseId,
        status,
      },
    });
    students.push(student);

    // Primary StudentBatch enrollment
    await prisma.studentBatch.upsert({
      where: {
        tenantId_studentId_batchId: {
          tenantId: tenant.id,
          studentId: student.id,
          batchId: primaryBatch.id,
        },
      },
      update: { status: EnrollmentStatus.ACTIVE },
      create: {
        tenantId: tenant.id,
        studentId: student.id,
        batchId: primaryBatch.id,
        enrolledAt: student.admissionDate,
        status: EnrollmentStatus.ACTIVE,
      },
    });
  }

  // Multi-batch enrollment for 3 students (HSC students also enrolled in University Admission Prep)
  const multiBatchStudentIndices = [20, 21, 22];
  for (const idx of multiBatchStudentIndices) {
    const st = students[idx]!;
    await prisma.studentBatch.upsert({
      where: {
        tenantId_studentId_batchId: {
          tenantId: tenant.id,
          studentId: st.id,
          batchId: batches[4]!.id,
        },
      },
      update: { status: EnrollmentStatus.ACTIVE },
      create: {
        tenantId: tenant.id,
        studentId: st.id,
        batchId: batches[4]!.id,
        enrolledAt: utcDate(2026, 3, 2),
        status: EnrollmentStatus.ACTIVE,
        notes: "Dual enrollment: HSC + University Prep",
      },
    });
  }

  // 8. GuardianStudent links (demo guardian linked to first 2 students as siblings)
  for (const [idx, rel] of [
    [0, "Father"],
    [1, "Father"],
  ] as const) {
    await prisma.guardianStudent.upsert({
      where: {
        tenantId_guardianUserId_studentId: {
          tenantId: tenant.id,
          guardianUserId: guardianUser.id,
          studentId: students[idx]!.id,
        },
      },
      update: { relationship: rel, isPrimary: true },
      create: {
        tenantId: tenant.id,
        guardianUserId: guardianUser.id,
        studentId: students[idx]!.id,
        relationship: rel,
        isPrimary: true,
      },
    });
  }

  // 9. Attendance Records (10 class days anchored near current demo timeline)
  const attendanceDates = [
    utcDate(2026, 12, 1),
    utcDate(2026, 12, 3),
    utcDate(2026, 12, 5),
    utcDate(2026, 12, 7),
    utcDate(2026, 12, 8),
    utcDate(2026, 12, 10),
    utcDate(2026, 12, 12),
    utcDate(2026, 12, 13),
    utcDate(2026, 12, 14),
    utcDate(2026, 12, 15),
  ];

  const existingAttendanceCount = await prisma.attendance.count({
    where: { tenantId: tenant.id },
  });
  if (existingAttendanceCount === 0) {
    const activeEnrollments = await prisma.studentBatch.findMany({
      where: { tenantId: tenant.id, status: EnrollmentStatus.ACTIVE },
    });
    const attendanceRows = [];
    for (let dIdx = 0; dIdx < attendanceDates.length; dIdx++) {
      const date = attendanceDates[dIdx]!;
      for (let eIdx = 0; eIdx < activeEnrollments.length; eIdx++) {
        const enr = activeEnrollments[eIdx]!;
        const mod = (dIdx * 7 + eIdx) % 12;
        const status =
          mod === 0
            ? AttendanceStatus.ABSENT
            : mod === 1
              ? AttendanceStatus.LATE
              : AttendanceStatus.PRESENT;
        attendanceRows.push({
          tenantId: tenant.id,
          studentId: enr.studentId,
          batchId: enr.batchId,
          date,
          status,
          markedById: dIdx % 2 === 0 ? teacherUser.id : staffUser.id,
        });
      }
    }
    await prisma.attendance.createMany({
      data: attendanceRows,
      skipDuplicates: true,
    });
  }

  // 10. Fee Records & Append-Only Fee Payments (Oct, Nov, Dec 2026)
  const existingFeeCount = await prisma.feeRecord.count({
    where: { tenantId: tenant.id },
  });
  if (existingFeeCount === 0) {
    let receiptSeq = 1;
    const methods = [
      PaymentMethod.CASH,
      PaymentMethod.BKASH,
      PaymentMethod.NAGAD,
      PaymentMethod.BANK_TRANSFER,
    ];
    const billingPeriods = [
      { year: 2026, month: 10 },
      { year: 2026, month: 11 },
      { year: 2026, month: 12 },
    ];

    // Map active course enrollments per student
    const allEnrollments = await prisma.studentBatch.findMany({
      where: { tenantId: tenant.id, status: EnrollmentStatus.ACTIVE },
      include: { batch: { include: { course: true } } },
    });

    const studentCourses = new Map<string, Array<{ courseId: string; monthlyFee: number }>>();
    for (const enr of allEnrollments) {
      const list = studentCourses.get(enr.studentId) ?? [];
      if (!list.some((item) => item.courseId === enr.batch.courseId)) {
        list.push({
          courseId: enr.batch.courseId,
          monthlyFee: Number(enr.batch.course.monthlyFee),
        });
      }
      studentCourses.set(enr.studentId, list);
    }

    for (let sIdx = 0; sIdx < students.length; sIdx++) {
      const st = students[sIdx]!;
      const enrolledCourses = studentCourses.get(st.id) ?? [];
      for (const courseInfo of enrolledCourses) {
        for (const period of billingPeriods) {
          const discount = sIdx % 10 === 0 ? 500 : 0;
          const netDue = courseInfo.monthlyFee - discount;

          // Oct: mostly paid; Nov: mix of paid/partial; Dec: mix of paid/partial/unpaid
          let paidAmount = 0;
          let status: FeeStatus = FeeStatus.UNPAID;
          if (period.month === 10) {
            paidAmount = netDue;
            status = FeeStatus.PAID;
          } else if (period.month === 11) {
            if (sIdx % 7 === 0) {
              paidAmount = Math.round(netDue / 2);
              status = FeeStatus.PARTIAL;
            } else {
              paidAmount = netDue;
              status = FeeStatus.PAID;
            }
          } else {
            if (sIdx % 3 === 0) {
              paidAmount = netDue;
              status = FeeStatus.PAID;
            } else if (sIdx % 5 === 0) {
              paidAmount = Math.round(netDue / 2);
              status = FeeStatus.PARTIAL;
            } else {
              paidAmount = 0;
              status = FeeStatus.UNPAID;
            }
          }

          const feeRec = await prisma.feeRecord.create({
            data: {
              tenantId: tenant.id,
              studentId: st.id,
              courseId: courseInfo.courseId,
              billingMonth: period.month,
              billingYear: period.year,
              amountDue: courseInfo.monthlyFee,
              discountAmount: discount,
              amountPaid: paidAmount,
              dueDate: utcDate(period.year, period.month, 10),
              status,
            },
          });

          if (paidAmount > 0) {
            const receiptNumber = `RCP-2026-${String(receiptSeq++).padStart(5, "0")}`;
            const method = methods[(sIdx + period.month) % methods.length]!;
            const payment = await prisma.feePayment.create({
              data: {
                tenantId: tenant.id,
                feeRecordId: feeRec.id,
                studentId: st.id,
                receiptNumber,
                entryType: FeePaymentEntryType.PAYMENT,
                direction: FeeLedgerDirection.CREDIT,
                amount: paidAmount,
                paymentMethod: method,
                transactionRef:
                  method === PaymentMethod.CASH
                    ? null
                    : `TXN${period.year}${period.month}${String(receiptSeq).padStart(4, "0")}`,
                paidAt: utcDate(period.year, period.month, (sIdx % 12) + 2),
                recordedById: staffUser.id,
                notes: `Monthly tuition payment (${period.month}/${period.year})`,
              },
            });

            // Demonstrate one partial reversal entry on a Dec payment (idx 0)
            if (sIdx === 3 && period.month === 12 && paidAmount > 500) {
              const reversalAmt = 500;
              const revReceipt = `RCP-2026-${String(receiptSeq++).padStart(5, "0")}`;
              await prisma.feePayment.create({
                data: {
                  tenantId: tenant.id,
                  feeRecordId: feeRec.id,
                  studentId: st.id,
                  receiptNumber: revReceipt,
                  entryType: FeePaymentEntryType.REVERSAL,
                  direction: FeeLedgerDirection.DEBIT,
                  amount: reversalAmt,
                  paymentMethod: method,
                  reversedPaymentId: payment.id,
                  paidAt: utcDate(2026, 12, 11),
                  recordedById: ownerUser.id,
                  notes: "Overcharge correction reversal",
                },
              });
              const updatedPaid = paidAmount - reversalAmt;
              await prisma.feeRecord.update({
                where: { id: feeRec.id },
                data: {
                  amountPaid: updatedPaid,
                  status: updatedPaid >= netDue ? FeeStatus.PAID : FeeStatus.PARTIAL,
                },
              });
            }
          }
        }
      }
    }
  }

  // 11. Examinations & Exam Results (4 Exams: 3 Published, 1 Scheduled)
  const existingExams = await prisma.examination.count({
    where: { tenantId: tenant.id },
  });
  if (existingExams === 0) {
    const examDefs = [
      {
        title: "SSC Physics Chapter 1–4 Monthly Test",
        examType: ExamType.MONTHLY,
        subject: "Physics",
        courseId: sscCourse.id,
        batchId: batches[0]!.id,
        examDate: utcDate(2026, 11, 20),
        totalMarks: 100,
        passMarks: 40,
        status: ExamStatus.PUBLISHED,
        description: "Covers Motion, Force, Work, Power, and Energy.",
      },
      {
        title: "HSC Physics Vector & Dynamics Model Test",
        examType: ExamType.MODEL_TEST,
        subject: "Physics",
        courseId: hscCourse.id,
        batchId: batches[2]!.id,
        examDate: utcDate(2026, 11, 28),
        totalMarks: 100,
        passMarks: 40,
        status: ExamStatus.PUBLISHED,
        description: "CQ + MCQ standard board format assessment.",
      },
      {
        title: "University Admission Weekly Speed Test #4",
        examType: ExamType.WEEKLY,
        subject: "Physics & Math",
        courseId: uniCourse.id,
        batchId: batches[4]!.id,
        examDate: utcDate(2026, 12, 8),
        totalMarks: 60,
        passMarks: 24,
        status: ExamStatus.PUBLISHED,
        description: "60-minute MCQ competitive speed evaluation.",
      },
      {
        title: "HSC Organic Chemistry Final Mock",
        examType: ExamType.FINAL,
        subject: "Chemistry",
        courseId: hscCourse.id,
        batchId: batches[3]!.id,
        examDate: utcDate(2026, 12, 24),
        totalMarks: 100,
        passMarks: 40,
        status: ExamStatus.SCHEDULED,
        description: "Upcoming full-syllabus Organic Chemistry evaluation.",
      },
    ];

    for (const def of examDefs) {
      const exam = await prisma.examination.create({
        data: { tenantId: tenant.id, ...def },
      });

      if (def.status === ExamStatus.PUBLISHED) {
        const batchStudents = await prisma.studentBatch.findMany({
          where: {
            tenantId: tenant.id,
            batchId: def.batchId,
            status: EnrollmentStatus.ACTIVE,
          },
          orderBy: { studentId: "asc" },
        });

        const rawResults = batchStudents.map((sb, idx) => {
          const base = def.totalMarks === 60 ? 56 - idx * 2.5 : 94 - idx * 4.5;
          const marks = Math.max(25, Math.min(def.totalMarks, Math.round(base)));
          const percentage = Number(((marks / def.totalMarks) * 100).toFixed(2));
          return {
            studentId: sb.studentId,
            marksObtained: marks,
            percentage,
            grade: computeGrade(percentage),
            isPassed: marks >= def.passMarks,
          };
        });

        // Sort descending for tie-aware dense/standard competition ranking
        rawResults.sort((a, b) => b.marksObtained - a.marksObtained);
        let currentRank = 0;
        let lastScore = -1;
        for (let rIdx = 0; rIdx < rawResults.length; rIdx++) {
          const item = rawResults[rIdx]!;
          if (item.marksObtained !== lastScore) {
            currentRank = rIdx + 1;
            lastScore = item.marksObtained;
          }
          await prisma.examResult.create({
            data: {
              tenantId: tenant.id,
              examinationId: exam.id,
              batchId: exam.batchId,
              studentId: item.studentId,
              marksObtained: item.marksObtained,
              percentage: item.percentage,
              grade: item.grade,
              isPassed: item.isPassed,
              rank: currentRank,
              enteredById: teacherUser.id,
            },
          });
        }
      }
    }
  }

  // 12. Admission Inquiries (12 leads across all 5 statuses)
  const existingInquiries = await prisma.admissionInquiry.count({
    where: { tenantId: tenant.id },
  });
  if (existingInquiries === 0) {
    const inquiries = [
      { applicantName: "Nafisuzzaman Chowdhury", phone: "+8801911000101", email: "nafis@example.com", guardianName: "Selim Chowdhury", guardianPhone: "+8801711000101", interestedCourseId: hscCourse.id, source: InquirySource.WEBSITE, status: LeadStatus.NEW, followUpNotes: "Submitted online form for HSC Science Morning batch." },
      { applicantName: "Tasnia Tabassum", phone: "+8801911000102", email: "tasnia@example.com", guardianName: "Rezaul Karim", guardianPhone: "+8801711000102", interestedCourseId: uniCourse.id, source: InquirySource.WEBSITE, status: LeadStatus.NEW, followUpNotes: "Interested in DU Ka admission prep." },
      { applicantName: "Rifat Hossain", phone: "+8801911000103", guardianName: "Delwar Hossain", guardianPhone: "+8801711000103", interestedCourseId: sscCourse.id, source: InquirySource.WALK_IN, status: LeadStatus.CONTACTED, followUpNotes: "Visited Dhanmondi campus; requested morning schedule.", nextFollowUpDate: utcDate(2026, 12, 18) },
      { applicantName: "Marium Akter", phone: "+8801911000104", guardianName: "Jahangir Alam", guardianPhone: "+8801711000104", interestedCourseId: hscCourse.id, source: InquirySource.FACEBOOK, status: LeadStatus.CONTACTED, followUpNotes: "Called guardian; sending fee structure brochure." },
      { applicantName: "Sajidul Islam", phone: "+8801911000105", guardianName: "Nazrul Islam", guardianPhone: "+8801711000105", interestedCourseId: uniCourse.id, source: InquirySource.PHONE, status: LeadStatus.INTERESTED, followUpNotes: "Attended demo Physics class, ready to confirm next week.", nextFollowUpDate: utcDate(2026, 12, 19) },
      { applicantName: "Farzana Yeasmin", phone: "+8801911000106", guardianName: "Habibur Rahman", guardianPhone: "+8801711000106", interestedCourseId: sscCourse.id, source: InquirySource.REFERRAL, status: LeadStatus.INTERESTED, followUpNotes: "Referred by existing student Arafat Rahman." },
      { applicantName: "Tanjil Ahmed", phone: "+8801911000107", guardianName: "Kabir Ahmed", guardianPhone: "+8801711000107", interestedCourseId: sscCourse.id, source: InquirySource.WEBSITE, status: LeadStatus.INTERESTED, followUpNotes: "Asked about sibling discount." },
      { applicantName: "Arafat Rahman", phone: "+8801815100000", email: "student@brightfuture.demo", guardianName: "Kamrul Hasan Rahman", guardianPhone: "+8801715000001", interestedCourseId: sscCourse.id, source: InquirySource.WALK_IN, status: LeadStatus.ENROLLED, convertedStudentId: students[0]!.id, followUpNotes: "Enrolled in SSC Science Morning A." },
      { applicantName: "Nadia Islam", phone: "+8801815100001", guardianName: "Kamrul Hasan Rahman", guardianPhone: "+8801715000001", interestedCourseId: sscCourse.id, source: InquirySource.REFERRAL, status: LeadStatus.ENROLLED, convertedStudentId: students[1]!.id, followUpNotes: "Enrolled alongside brother." },
      { applicantName: "Zayed Hossain", phone: "+8801815100002", guardianName: "Mizanur Hossain", guardianPhone: "+8801715100002", interestedCourseId: sscCourse.id, source: InquirySource.WEBSITE, status: LeadStatus.ENROLLED, convertedStudentId: students[2]!.id, followUpNotes: "Converted from website inquiry." },
      { applicantName: "Rashedul Hasan", phone: "+8801911000111", guardianName: "Mosharraf Hasan", guardianPhone: "+8801711000111", interestedCourseId: hscCourse.id, source: InquirySource.FACEBOOK, status: LeadStatus.NOT_INTERESTED, followUpNotes: "Prefers Mirpur branch location." },
      { applicantName: "Shanta Islam", phone: "+8801911000112", guardianName: "Moklesur Islam", guardianPhone: "+8801711000112", interestedCourseId: uniCourse.id, source: InquirySource.PHONE, status: LeadStatus.NOT_INTERESTED, followUpNotes: "Joined residential program elsewhere." },
    ];
    await prisma.admissionInquiry.createMany({
      data: inquiries.map((inq) => ({
        tenantId: tenant.id,
        assignedToId: staffUser.id,
        ...inq,
      })),
    });
  }

  // 13. Notices (6 Notices)
  const existingNotices = await prisma.notice.count({
    where: { tenantId: tenant.id },
  });
  if (existingNotices === 0) {
    const notices = [
      {
        title: "HSC Organic Chemistry Final Mock Exam Schedule",
        content:
          "All HSC Science Evening B students are informed that the Organic Chemistry Final Mock Examination will be held on December 24, 2026 at 5:15 PM in Room 202. Bring calculators and admit slips.",
        category: NoticeCategory.EXAM,
        targetAudience: NoticeAudience.STUDENTS,
        isPublished: true,
        isPinned: true,
        publishedAt: utcDate(2026, 12, 12),
      },
      {
        title: "December Monthly Tuition Fee Payment Reminder",
        content:
          "Guardians and students are kindly requested to clear December 2026 monthly tuition fees by December 20 via Cash at the reception desk or bKash/Nagad/Bank Transfer.",
        category: NoticeCategory.FEE,
        targetAudience: NoticeAudience.GUARDIANS,
        isPublished: true,
        isPinned: true,
        publishedAt: utcDate(2026, 12, 10),
      },
      {
        title: "Victory Day Holiday Notice – December 16",
        content:
          "Bright Future Coaching Center will remain closed on December 16, 2026 in observance of Victory Day. Regular classes will resume on December 17.",
        category: NoticeCategory.HOLIDAY,
        targetAudience: NoticeAudience.ALL,
        isPublished: true,
        isPinned: false,
        publishedAt: utcDate(2026, 12, 14),
      },
      {
        title: "New University Admission Batch Registration Open",
        content:
          "Admissions are now open for the January 2027 DU 'Ka' & Engineering intensive batch. Limited seats available (30 per batch).",
        category: NoticeCategory.ADMISSION,
        targetAudience: NoticeAudience.ALL,
        isPublished: true,
        isPinned: false,
        publishedAt: utcDate(2026, 12, 9),
      },
      {
        title: "Faculty Academic Review Meeting",
        content:
          "All subject teachers are requested to attend the monthly academic review meeting this Thursday at 1:00 PM in the Faculty Lounge.",
        category: NoticeCategory.ACADEMIC,
        targetAudience: NoticeAudience.TEACHERS,
        isPublished: true,
        isPinned: false,
        publishedAt: utcDate(2026, 12, 11),
      },
      {
        title: "Guardian-Teacher Progress Conference (Draft)",
        content:
          "Tentative schedule for Q1 Guardian-Teacher Meeting is under review and will be finalized next week.",
        category: NoticeCategory.GENERAL,
        targetAudience: NoticeAudience.GUARDIANS,
        isPublished: false,
        isPinned: false,
        publishedAt: null,
      },
    ];
    await prisma.notice.createMany({
      data: notices.map((n) => ({
        tenantId: tenant.id,
        authorId: ownerUser.id,
        ...n,
      })),
    });
  }

  // 14. Initial Audit Logs
  const existingLogs = await prisma.auditLog.count({
    where: { tenantId: tenant.id },
  });
  if (existingLogs === 0) {
    await prisma.auditLog.createMany({
      data: [
        {
          tenantId: tenant.id,
          userId: ownerUser.id,
          action: "TENANT_INITIALIZED",
          entityType: "Tenant",
          entityId: tenant.id,
          details: { name: tenant.name },
        },
        {
          tenantId: tenant.id,
          userId: teacherUser.id,
          action: "EXAM_RESULTS_PUBLISHED",
          entityType: "Examination",
          entityId: "demo-exam-seed",
          details: { title: "University Admission Weekly Speed Test #4" },
        },
        {
          tenantId: tenant.id,
          userId: staffUser.id,
          action: "FEE_COLLECTION_BATCH",
          entityType: "FeePayment",
          entityId: "dec-2026-batch",
          details: { note: "Recorded December tuition payments" },
        },
        {
          tenantId: null,
          userId: superAdmin.id,
          action: "PLATFORM_TENANT_PROVISIONED",
          entityType: "Tenant",
          entityId: tenant.id,
          details: { slug: tenant.slug },
        },
      ],
    });
  }

  console.log("Seed completed successfully for Bright Future Coaching Center.");
}

main()
  .catch((error) => {
    console.error("Error seeding database:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
