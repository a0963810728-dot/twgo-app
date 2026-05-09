export type DispatchStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'HEADING_TO_PICKUP'
  | 'ARRIVED'
  | 'IN_TRANSIT'
  | 'COMPLETED'
  | 'CANCELLED';

export type Priority = '一般' | '高' | '緊急';

export type PaymentStatus = 'UNPAID' | 'AUTHORIZED' | 'PAID' | 'REFUNDED' | 'CANCEL_FEE';

export type OrderOwnerRole = 'CUSTOMER' | 'DRIVER' | 'ADMIN';

export type ManagementRecordAction =
  | 'ORDER_CREATED'
  | 'ORDER_ACCEPTED'
  | 'STATUS_ADVANCED'
  | 'ORDER_CANCELLED'
  | 'PAYMENT_UPDATED'
  | 'ADMIN_NOTE';

export type OrderCoordinate = {
  latitude: number;
  longitude: number;
};

export type DispatchOrder = {
  id: string;
  date: string;
  time: string;
  scheduledAt?: string;
  packageId?: string;
  serviceType?: string;
  pickupCoordinate?: OrderCoordinate;
  dropoffCoordinate?: OrderCoordinate;
  people: number;
  amount: number;
  pickup: string;
  additionalPickups?: string[];
  dropoff: string;
  additionalDropoffs?: string[];
  note?: string;
  status: DispatchStatus;
  priority: Priority;
  etaMinutes: number;
  distanceKm: number;
  createdAt: string;
  acceptedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  driverId?: string;
  driverName?: string;
  customerId?: string;
  createdByRole?: OrderOwnerRole;
  createdByUserId?: string;
  totalFee: string;
  collectFromCustomer: string;
  vendorFee: string;
  tax: string;
  driverNet: string;
  rebateBankCode?: string;
  rebateBankAccount?: string;
  rebateRate?: number;
  customerName: string;
  phone: string;
  email?: string;
  paymentMethod: string;
  paymentStatus?: PaymentStatus;
  flightNumber?: string;
};

export type ManagementRecord = {
  id: string;
  orderId?: string;
  action: ManagementRecordAction;
  title: string;
  description: string;
  createdAt: string;
  actorId?: string;
  actorName: string;
  actorRole?: OrderOwnerRole;
  beforeStatus?: DispatchStatus;
  afterStatus?: DispatchStatus;
  beforePaymentStatus?: PaymentStatus;
  afterPaymentStatus?: PaymentStatus;
};

export type ChatMessage = {
  id: string;
  orderId: string;
  senderRole: OrderOwnerRole;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
};

export type CreateDispatchOrderInput = Omit<
  DispatchOrder,
  'id' | 'status' | 'priority' | 'etaMinutes' | 'distanceKm' | 'createdAt' | 'acceptedAt' | 'completedAt' | 'cancelledAt' | 'cancellationReason' | 'driverId'
> & {
  priority?: Priority;
  etaMinutes?: number;
  distanceKm?: number;
};

export const STATUS_LABELS: Record<DispatchStatus, string> = {
  OPEN: '新單待接',
  ASSIGNED: '已指派',
  HEADING_TO_PICKUP: '前往接客',
  ARRIVED: '已抵達',
  IN_TRANSIT: '行程中',
  COMPLETED: '已完成',
  CANCELLED: '已取消',
};

export const STATUS_STEPS: DispatchStatus[] = [
  'OPEN',
  'ASSIGNED',
  'HEADING_TO_PICKUP',
  'ARRIVED',
  'IN_TRANSIT',
  'COMPLETED',
];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  UNPAID: '未付款',
  AUTHORIZED: '已授權',
  PAID: '已收款',
  REFUNDED: '退款',
  CANCEL_FEE: '取消費',
};

export const MANAGEMENT_ACTION_LABELS: Record<ManagementRecordAction, string> = {
  ORDER_CREATED: '建立訂單',
  ORDER_ACCEPTED: '司機接單',
  STATUS_ADVANCED: '狀態推進',
  ORDER_CANCELLED: '取消訂單',
  PAYMENT_UPDATED: '付款更新',
  ADMIN_NOTE: '後台紀錄',
};
