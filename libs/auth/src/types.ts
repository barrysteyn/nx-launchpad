export const ADMIN_ROLE = 'admin' as const;

export interface AuthPayload {
  id: string;
  email: string;
  role?: string | null;
  orgId?: string | null;
  [key: string]: unknown;
}
