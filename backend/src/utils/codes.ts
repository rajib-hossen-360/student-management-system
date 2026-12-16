import type { Prisma } from "../generated/prisma/client.js";

function extractTrailingNumber(code: string): number {
  const match = /(\d+)$/.exec(code);
  return match ? Number.parseInt(match[1]!, 10) : 0;
}

export async function generateNextStudentCode(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `BFCC-${year}-`;
  const existing = await tx.student.findMany({
    where: { tenantId, studentCode: { startsWith: prefix } },
    select: { studentCode: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    maxSeq = Math.max(maxSeq, extractTrailingNumber(row.studentCode));
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}

export async function generateNextEmployeeCode(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<string> {
  const existing = await tx.teacher.findMany({
    where: { tenantId, employeeCode: { startsWith: "TCH-" } },
    select: { employeeCode: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    maxSeq = Math.max(maxSeq, extractTrailingNumber(row.employeeCode));
  }
  return `TCH-${String(maxSeq + 1).padStart(3, "0")}`;
}

export async function generateNextBatchCode(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<string> {
  const existing = await tx.batch.findMany({
    where: { tenantId, code: { startsWith: "BCH-" } },
    select: { code: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    maxSeq = Math.max(maxSeq, extractTrailingNumber(row.code));
  }
  const totalBatches = await tx.batch.count({ where: { tenantId } });
  const nextNum = Math.max(maxSeq, totalBatches) + 1;
  return `BCH-${String(nextNum).padStart(3, "0")}`;
}

export function sanitizeReceiptPrefix(rawPrefix?: string | null): string {
  const cleaned = (rawPrefix ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
  return cleaned.length >= 2 ? cleaned : "RCP";
}

export async function generateNextReceiptNumber(
  tx: Prisma.TransactionClient,
  tenantId: string,
  rawPrefix?: string | null
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const basePrefix = sanitizeReceiptPrefix(rawPrefix);
  const prefix = `${basePrefix}-${year}-`;
  const existing = await tx.feePayment.findMany({
    where: { tenantId, receiptNumber: { startsWith: prefix } },
    select: { receiptNumber: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    maxSeq = Math.max(maxSeq, extractTrailingNumber(row.receiptNumber));
  }
  return `${prefix}${String(maxSeq + 1).padStart(5, "0")}`;
}

export async function generateNextApplicationRef(
  tx: Prisma.TransactionClient,
  tenantId: string
): Promise<string> {
  const year = new Date().getUTCFullYear();
  const prefix = `ADM-${year}-`;
  const existing = await tx.admissionApplication.findMany({
    where: { tenantId, applicationRef: { startsWith: prefix } },
    select: { applicationRef: true },
  });
  let maxSeq = 0;
  for (const row of existing) {
    maxSeq = Math.max(maxSeq, extractTrailingNumber(row.applicationRef));
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
}
