import { prisma } from "../config/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";

interface AuditInput {
  tenantId: string | null;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details?: Prisma.InputJsonValue;
}

export async function recordAuditLog(
  input: AuditInput,
  tx?: Prisma.TransactionClient
) {
  const client = tx ?? prisma;
  return client.auditLog.create({
    data: {
      tenantId: input.tenantId,
      userId: input.userId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      ...(input.details !== undefined ? { details: input.details } : {}),
    },
  });
}
