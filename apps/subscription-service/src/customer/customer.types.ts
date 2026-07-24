export enum CustomerStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export interface CustomerSnapshot {
  id: string;
  status: CustomerStatus;
  firstName: string;
  lastName: string;
  email: string;
}
