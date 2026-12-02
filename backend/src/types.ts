export type Role = 'ADMIN' | 'DISPATCHER' | 'TECHNICIAN' | 'CLIENT';

export interface AuthUser {
  id: number;
  companyId: number;
  clientId: number | null;
  email: string;
  fullName: string;
  role: Role;
  technicianId?: number | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export type WorkOrderStatus =
  | 'NEW'
  | 'ASSIGNED'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'COMPLETED'
  | 'CANCELLED';
