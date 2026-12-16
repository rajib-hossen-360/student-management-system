import type { SubscriptionPlan, UserRole } from "../generated/prisma/client.js";

export interface AuthContext {
  userId: string;
  role: UserRole;
  tenantId: string | null;
  email: string;
  name: string;
  teacherId: string | null;
  studentId: string | null;
  tenant: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
    subscriptionPlan: SubscriptionPlan;
  } | null;
}

export interface TenantAuthContext extends AuthContext {
  tenantId: string;
  tenant: NonNullable<AuthContext["tenant"]>;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
