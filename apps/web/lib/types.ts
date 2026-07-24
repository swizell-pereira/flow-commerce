export type UserRole = "OWNER" | "ADMIN" | "STAFF" | "MEMBER";

export interface User {
  id: string;
  tenantId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  user: User;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PageMeta;
}

export interface ApiError {
  success: false;
  message: string;
  errorCode?: string;
  meta?: Record<string, unknown>;
}

export interface PageMeta {
  page?: number;
  pageSize?: number;
  itemCount?: number;
  pageCount?: number;
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
}

export interface DashboardOverview {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  totalMembershipPlans: number;
  activeMembershipPlans: number;
  activeSubscriptions: number;
  frozenSubscriptions: number;
  expiredSubscriptions: number;
  cancelledSubscriptions: number;
  pendingSubscriptions: number;
  monthlyRevenue: string;
  yearlyRevenue: string;
  outstandingInvoices: number;
  outstandingInvoiceAmount: string;
  todaysCheckIns: number;
  membersCurrentlyInside: number;
  averageDailyAttendance: number;
  timezone: string;
}

export interface Customer {
  id: string;
  tenantId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  joinedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface MembershipPlan {
  id: string;
  name: string;
  description: string | null;
  duration: number;
  durationUnit: "DAY" | "WEEK" | "MONTH" | "YEAR";
  price: string;
  joiningFee: string;
  currency: string;
  status: "ACTIVE" | "INACTIVE";
  freezeAllowed: boolean;
  displayOrder: number;
}

export interface Subscription {
  id: string;
  customerId: string;
  membershipPlanId: string;
  status: string;
  startDate: string;
  endDate: string;
  planPrice: string;
  amountPaid: string;
  currency: string;
  autoRenew: boolean;
}

export interface Payment {
  id: string;
  customerId: string;
  subscriptionId: string;
  totalAmount: string;
  currency: string;
  paymentMethod: string;
  status: string;
  paidAt: string | null;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  customerId: string;
  checkInTime: string;
  checkOutTime: string | null;
  accessStatus: string;
  denialReason: string | null;
}

export interface Tenant {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  timezone: string;
  currency: string;
  logo: string | null;
  isActive: boolean;
}

export const STAFF_ROLES: UserRole[] = ["OWNER", "ADMIN", "STAFF"];

export function isStaff(role: UserRole): boolean {
  return STAFF_ROLES.includes(role);
}

export function homePathForRole(role: UserRole): string {
  return isStaff(role) ? "/dashboard" : "/member";
}

export function displayName(user: Pick<User, "firstName" | "lastName">): string {
  return `${user.firstName} ${user.lastName}`.trim();
}
