/** Mirrors monolith UserRole — JWT claim only until auth-service. */
export enum UserRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  STAFF = 'STAFF',
  MEMBER = 'MEMBER',
}

export interface JwtPayload {
  sub: string;
  tenantId: string;
  role: UserRole;
  tokenVersion: number;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  id: string;
  tenantId: string;
  role: UserRole;
  tokenVersion: number;
}
