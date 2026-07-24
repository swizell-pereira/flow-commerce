export const MEMBERSHIP_PLAN_SORT_FIELDS = [
  'name',
  'price',
  'createdAt',
  'displayOrder',
] as const;

export type MembershipPlanSortField =
  (typeof MEMBERSHIP_PLAN_SORT_FIELDS)[number];
