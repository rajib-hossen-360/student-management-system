-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'ADMITTED');

-- AlterTable
ALTER TABLE "Examination" ADD COLUMN     "durationMinutes" INTEGER DEFAULT 60;

-- CreateTable
CREATE TABLE "AdmissionApplication" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationRef" TEXT NOT NULL,
    "inquiryId" TEXT,
    "applicantName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "address" TEXT,
    "gender" "Gender",
    "dateOfBirth" DATE,
    "guardianName" TEXT NOT NULL,
    "guardianPhone" TEXT NOT NULL,
    "guardianRelation" TEXT NOT NULL DEFAULT 'Guardian',
    "courseId" TEXT NOT NULL,
    "preferredBatchId" TEXT,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "decisionNotes" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "admittedAt" TIMESTAMP(3),
    "convertedStudentId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdmissionApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdmissionApplication_tenantId_status_deletedAt_idx" ON "AdmissionApplication"("tenantId", "status", "deletedAt");

-- CreateIndex
CREATE INDEX "AdmissionApplication_tenantId_inquiryId_deletedAt_idx" ON "AdmissionApplication"("tenantId", "inquiryId", "deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AdmissionApplication_tenantId_id_key" ON "AdmissionApplication"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AdmissionApplication_tenantId_applicationRef_key" ON "AdmissionApplication"("tenantId", "applicationRef");

-- AddForeignKey
ALTER TABLE "AdmissionApplication" ADD CONSTRAINT "AdmissionApplication_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionApplication" ADD CONSTRAINT "AdmissionApplication_tenantId_inquiryId_fkey" FOREIGN KEY ("tenantId", "inquiryId") REFERENCES "AdmissionInquiry"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionApplication" ADD CONSTRAINT "AdmissionApplication_tenantId_courseId_fkey" FOREIGN KEY ("tenantId", "courseId") REFERENCES "Course"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionApplication" ADD CONSTRAINT "AdmissionApplication_tenantId_preferredBatchId_fkey" FOREIGN KEY ("tenantId", "preferredBatchId") REFERENCES "Batch"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionApplication" ADD CONSTRAINT "AdmissionApplication_tenantId_reviewedById_fkey" FOREIGN KEY ("tenantId", "reviewedById") REFERENCES "User"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionApplication" ADD CONSTRAINT "AdmissionApplication_tenantId_convertedStudentId_fkey" FOREIGN KEY ("tenantId", "convertedStudentId") REFERENCES "Student"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CheckConstraint
ALTER TABLE "Examination" ADD CONSTRAINT "chk_examination_duration_positive" CHECK ("durationMinutes" IS NULL OR "durationMinutes" > 0);
