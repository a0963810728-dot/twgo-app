import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { mockOrders } from '../data/mockOrders';
import { ChatMessage, CreateDispatchOrderInput, DispatchOrder, DispatchStatus, ManagementRecord, ManagementRecordAction, PAYMENT_STATUS_LABELS, PaymentStatus, Priority, STATUS_LABELS, STATUS_STEPS } from '../types/dispatch';
import { useAuth } from './AuthContext';
import {
  listOrders as apiListOrders,
  listRecords as apiListRecords,
  createOrder as apiCreateOrder,
  acceptOrder as apiAcceptOrder,
  advanceOrder as apiAdvanceOrder,
  cancelOrder as apiCancelOrder,
} from '../services/api';

const isDemoUser = (id?: string) => !!id && id.endsWith('-demo');

type DispatchContextValue = {
  orders: DispatchOrder[];
  managementRecords: ManagementRecord[];
  activeOrder?: DispatchOrder;
  createOrder: (input: CreateDispatchOrderInput) => DispatchOrder;
  acceptOrder: (orderId: string) => boolean;
  advanceOrder: (orderId: string) => DispatchStatus;
  cancelOrder: (orderId: string, reason?: string) => void;
  markOrderPayment: (orderId: string, paymentStatus: PaymentStatus, note?: string) => boolean;
  addAdminOrderNote: (orderId: string, note: string) => boolean;
  getOrderById: (orderId: string) => DispatchOrder | undefined;
  sendMessage: (orderId: string, text: string) => ChatMessage;
  getMessagesByOrderId: (orderId: string) => ChatMessage[];
};

const DRIVER_ID = 'driver-demo';
const ORDERS_STORAGE_KEY = 'tw-go-dispatch-orders-v4';
const MANAGEMENT_RECORDS_STORAGE_KEY = 'tw-go-management-records-v1';
const MESSAGES_STORAGE_KEY = 'tw-go-chat-messages-v1';
const DispatchContext = createContext<DispatchContextValue | undefined>(undefined);

const generateOrderId = (existingOrders: DispatchOrder[]) => {
  let orderId = `DX${Math.floor(1000 + Math.random() * 9000)}`;

  while (existingOrders.some(order => order.id === orderId)) {
    orderId = `DX${Math.floor(1000 + Math.random() * 9000)}`;
  }

  return orderId;
};

const normalizeMoney = (value: string | number) => {
  const numericValue = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9]/g, '')) || 0;
  return numericValue.toLocaleString('zh-TW');
};

const validStatuses: DispatchStatus[] = ['OPEN', 'ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'];
const validPriorities: Priority[] = ['一般', '高', '緊急'];
const validPaymentStatuses: PaymentStatus[] = ['UNPAID', 'AUTHORIZED', 'PAID', 'REFUNDED', 'CANCEL_FEE'];
const validRecordActions: ManagementRecordAction[] = ['ORDER_CREATED', 'ORDER_ACCEPTED', 'STATUS_ADVANCED', 'ORDER_CANCELLED', 'PAYMENT_UPDATED', 'ADMIN_NOTE'];
const electronicPaymentMethods = ['信用卡', 'ATM'];

const parseMoneyAmount = (value: unknown) => Number(String(value ?? '').replace(/[^0-9]/g, '')) || 0;

const createRecordId = () => `MR${Date.now()}${Math.floor(1000 + Math.random() * 9000)}`;

const formatOrderRoute = (order: Pick<DispatchOrder, 'pickup' | 'dropoff'>) => `${order.pickup} → ${order.dropoff}`;

const createManagementRecord = (input: Omit<ManagementRecord, 'id' | 'createdAt' | 'actorName'> & { actorName?: string }, actor?: { id: string; name: string; role: ManagementRecord['actorRole'] }): ManagementRecord => ({
  ...input,
  id: createRecordId(),
  createdAt: new Date().toISOString(),
  actorId: actor?.id ?? input.actorId,
  actorName: actor?.name ?? input.actorName ?? '系統',
  actorRole: actor?.role ?? input.actorRole,
});

const createSeedRecord = (record: Omit<ManagementRecord, 'actorName'> & { actorName?: string }): ManagementRecord => ({
  actorName: '系統匯入',
  ...record,
});

const sortRecordsDesc = (records: ManagementRecord[]) => (
  [...records].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
);

const createInitialManagementRecords = (orders: DispatchOrder[]) => sortRecordsDesc(orders.flatMap(order => {
  const records: ManagementRecord[] = [
    createSeedRecord({
      id: `MR-${order.id}-created`,
      orderId: order.id,
      action: 'ORDER_CREATED',
      title: `匯入訂單 ${order.id}`,
      description: `${order.customerName}｜${order.serviceType ?? '叫車服務'}｜${formatOrderRoute(order)}`,
      createdAt: order.createdAt,
      actorRole: order.createdByRole,
      afterStatus: order.status,
      afterPaymentStatus: order.paymentStatus,
    }),
  ];

  if (order.acceptedAt || order.driverId) {
    records.push(createSeedRecord({
      id: `MR-${order.id}-accepted`,
      orderId: order.id,
      action: 'ORDER_ACCEPTED',
      title: `接單紀錄 ${order.id}`,
      description: `司機 ${order.driverName ?? order.driverId ?? '未記錄'} 接下訂單`,
      createdAt: order.acceptedAt ?? order.createdAt,
      actorId: order.driverId,
      actorName: order.driverName ?? order.driverId ?? '系統匯入',
      actorRole: 'DRIVER',
      afterStatus: order.status,
    }));
  }

  if (order.completedAt || order.status === 'COMPLETED') {
    records.push(createSeedRecord({
      id: `MR-${order.id}-completed`,
      orderId: order.id,
      action: 'STATUS_ADVANCED',
      title: `完成訂單 ${order.id}`,
      description: `訂單完成，付款狀態：${order.paymentStatus ? PAYMENT_STATUS_LABELS[order.paymentStatus] : '未付款'}`,
      createdAt: order.completedAt ?? order.createdAt,
      actorId: order.driverId,
      actorName: order.driverName ?? order.driverId ?? '系統匯入',
      actorRole: order.driverId ? 'DRIVER' : undefined,
      afterStatus: 'COMPLETED',
      afterPaymentStatus: order.paymentStatus,
    }));
  }

  if (order.cancelledAt || order.status === 'CANCELLED') {
    records.push(createSeedRecord({
      id: `MR-${order.id}-cancelled`,
      orderId: order.id,
      action: 'ORDER_CANCELLED',
      title: `取消訂單 ${order.id}`,
      description: order.cancellationReason ? `取消原因：${order.cancellationReason}` : '訂單已取消',
      createdAt: order.cancelledAt ?? order.createdAt,
      actorName: '系統匯入',
      afterStatus: 'CANCELLED',
      afterPaymentStatus: order.paymentStatus,
    }));
  }

  return records;
}));

const getDefaultPaymentStatus = (paymentMethod: string, status: DispatchStatus): PaymentStatus => {
  if (electronicPaymentMethods.includes(paymentMethod)) {
    return status === 'COMPLETED' ? 'PAID' : 'AUTHORIZED';
  }

  return 'UNPAID';
};

const migrateStoredOrders = (storedOrders: unknown): DispatchOrder[] | undefined => {
  if (!Array.isArray(storedOrders)) {
    return undefined;
  }

  const usedIds = new Set<string>();
  const migratedOrders = storedOrders.reduce<DispatchOrder[]>((result, rawOrder) => {
    if (!rawOrder || typeof rawOrder !== 'object') {
      return result;
    }

    const order = rawOrder as Partial<DispatchOrder>;
    const fallbackId = generateOrderId(result);
    const id = typeof order.id === 'string' && order.id.trim() && !usedIds.has(order.id) ? order.id : fallbackId;
    const pickup = typeof order.pickup === 'string' && order.pickup.trim() ? order.pickup : '';
    const dropoff = typeof order.dropoff === 'string' && order.dropoff.trim() ? order.dropoff : '';

    if (!pickup || !dropoff) {
      return result;
    }

    const status = order.status && validStatuses.includes(order.status) ? order.status : 'OPEN';
    const priority = order.priority && validPriorities.includes(order.priority) ? order.priority : '一般';
    const createdByRole = order.createdByRole === 'CUSTOMER' || order.createdByRole === 'DRIVER' || order.createdByRole === 'ADMIN' ? order.createdByRole : undefined;
    const paymentMethod = typeof order.paymentMethod === 'string' && order.paymentMethod.trim() ? order.paymentMethod : '現金';
    const paymentStatus = order.paymentStatus && validPaymentStatuses.includes(order.paymentStatus)
      ? order.paymentStatus
      : getDefaultPaymentStatus(paymentMethod, status);
    const totalFeeAmount = parseMoneyAmount(order.totalFee || order.amount || 0);
    const amount = typeof order.amount === 'number' && Number.isFinite(order.amount) ? order.amount : totalFeeAmount;

    usedIds.add(id);
    result.push({
      ...order,
      id,
      date: typeof order.date === 'string' && order.date.trim() ? order.date : new Date().toISOString().slice(0, 10),
      time: typeof order.time === 'string' && order.time.trim() ? order.time : '00:00',
      status,
      priority,
      people: typeof order.people === 'number' && Number.isFinite(order.people) && order.people > 0 ? order.people : 1,
      amount,
      pickup,
      dropoff,
      etaMinutes: typeof order.etaMinutes === 'number' && Number.isFinite(order.etaMinutes) ? order.etaMinutes : Math.floor(5 + Math.random() * 12),
      distanceKm: typeof order.distanceKm === 'number' && Number.isFinite(order.distanceKm) ? order.distanceKm : Number((2 + Math.random() * 14).toFixed(1)),
      createdAt: typeof order.createdAt === 'string' && order.createdAt.trim() ? order.createdAt : new Date().toISOString(),
      totalFee: normalizeMoney(totalFeeAmount),
      collectFromCustomer: typeof order.collectFromCustomer === 'string' ? order.collectFromCustomer : '0',
      vendorFee: typeof order.vendorFee === 'string' ? order.vendorFee : '$0',
      tax: typeof order.tax === 'string' ? order.tax : '$0',
      driverNet: typeof order.driverNet === 'string' ? order.driverNet : '$' + normalizeMoney(amount),
      customerId: typeof order.customerId === 'string' && order.customerId.trim() ? order.customerId : undefined,
      createdByRole,
      createdByUserId: typeof order.createdByUserId === 'string' && order.createdByUserId.trim() ? order.createdByUserId : undefined,
      customerName: typeof order.customerName === 'string' ? order.customerName : '未填寫乘客',
      phone: typeof order.phone === 'string' ? order.phone : '',
      email: typeof order.email === 'string' ? order.email : '',
      paymentMethod,
      paymentStatus,
      flightNumber: typeof order.flightNumber === 'string' ? order.flightNumber : '',
    });

    return result;
  }, []);

  return migratedOrders.length ? migratedOrders : undefined;
};

const migrateStoredManagementRecords = (storedRecords: unknown): ManagementRecord[] | undefined => {
  if (!Array.isArray(storedRecords)) {
    return undefined;
  }

  const usedIds = new Set<string>();
  const migratedRecords = storedRecords.reduce<ManagementRecord[]>((result, rawRecord) => {
    if (!rawRecord || typeof rawRecord !== 'object') {
      return result;
    }

    const record = rawRecord as Partial<ManagementRecord>;

    if (!record.action || !validRecordActions.includes(record.action)) {
      return result;
    }

    const createdAt = typeof record.createdAt === 'string' && Number.isFinite(new Date(record.createdAt).getTime())
      ? record.createdAt
      : new Date().toISOString();
    const fallbackId = createRecordId();
    const id = typeof record.id === 'string' && record.id.trim() && !usedIds.has(record.id) ? record.id : fallbackId;

    usedIds.add(id);
    result.push({
      id,
      orderId: typeof record.orderId === 'string' && record.orderId.trim() ? record.orderId : undefined,
      action: record.action,
      title: typeof record.title === 'string' && record.title.trim() ? record.title : '後台紀錄',
      description: typeof record.description === 'string' && record.description.trim() ? record.description : '未提供說明',
      createdAt,
      actorId: typeof record.actorId === 'string' && record.actorId.trim() ? record.actorId : undefined,
      actorName: typeof record.actorName === 'string' && record.actorName.trim() ? record.actorName : '系統',
      actorRole: record.actorRole === 'CUSTOMER' || record.actorRole === 'DRIVER' || record.actorRole === 'ADMIN' ? record.actorRole : undefined,
      beforeStatus: record.beforeStatus && validStatuses.includes(record.beforeStatus) ? record.beforeStatus : undefined,
      afterStatus: record.afterStatus && validStatuses.includes(record.afterStatus) ? record.afterStatus : undefined,
      beforePaymentStatus: record.beforePaymentStatus && validPaymentStatuses.includes(record.beforePaymentStatus) ? record.beforePaymentStatus : undefined,
      afterPaymentStatus: record.afterPaymentStatus && validPaymentStatuses.includes(record.afterPaymentStatus) ? record.afterPaymentStatus : undefined,
    });

    return result;
  }, []);

  return migratedRecords.length ? sortRecordsDesc(migratedRecords) : undefined;
};

export function DispatchProvider({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAuth();
  const [orders, setOrders] = useState<DispatchOrder[]>(mockOrders);
  const [managementRecords, setManagementRecords] = useState<ManagementRecord[]>(() => createInitialManagementRecords(mockOrders));
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasLoadedStoredData, setHasLoadedStoredData] = useState(false);
  const currentDriverId = currentUser?.role === 'DRIVER' || currentUser?.role === 'ADMIN'
    ? (currentUser.id ?? DRIVER_ID)
    : DRIVER_ID;
  const isApiMode = !!currentUser && !isDemoUser(currentUser.id);

  useEffect(() => {
    (async () => {
      // Try API first for non-demo authenticated users; fall back to local on any failure.
      const shouldTryApi = currentUser && !isDemoUser(currentUser.id);
      let usedApi = false;

      if (shouldTryApi) {
        try {
          const apiOrders = await apiListOrders();
          setOrders(apiOrders);
          usedApi = true;

          if (currentUser?.role === 'ADMIN') {
            try {
              const apiRecords = await apiListRecords({ limit: 500 });
              setManagementRecords(apiRecords);
            } catch (recErr) {
              console.warn('[dispatch] api records failed, computing from orders:', recErr);
              setManagementRecords(createInitialManagementRecords(apiOrders));
            }
          } else {
            setManagementRecords(createInitialManagementRecords(apiOrders));
          }

          // Chat messages stay local (no backend yet); load if any.
          const storedMessages = await AsyncStorage.getItem(MESSAGES_STORAGE_KEY);
          if (storedMessages) {
            try {
              const parsed = JSON.parse(storedMessages);
              if (Array.isArray(parsed)) setMessages(parsed);
            } catch { /* ignore */ }
          }
        } catch (apiErr) {
          console.warn('[dispatch] api list failed, falling back to local:', apiErr);
        }
      }

      if (!usedApi) {
        try {
          const storedOrders = await AsyncStorage.getItem(ORDERS_STORAGE_KEY);
          const storedRecords = await AsyncStorage.getItem(MANAGEMENT_RECORDS_STORAGE_KEY);
          let nextOrders = mockOrders;

          if (storedOrders) {
            const parsedOrders = JSON.parse(storedOrders);

            const migratedOrders = migrateStoredOrders(parsedOrders);

            if (migratedOrders) {
              nextOrders = migratedOrders;
            }
          }

          setOrders(nextOrders);

          if (storedRecords) {
            const parsedRecords = JSON.parse(storedRecords);
            const migratedRecords = migrateStoredManagementRecords(parsedRecords);

            if (migratedRecords) {
              setManagementRecords(migratedRecords);
            } else {
              setManagementRecords(createInitialManagementRecords(nextOrders));
            }
          } else {
            setManagementRecords(createInitialManagementRecords(nextOrders));
          }

          const storedMessages = await AsyncStorage.getItem(MESSAGES_STORAGE_KEY);
          if (storedMessages) {
            try {
              const parsed = JSON.parse(storedMessages);
              if (Array.isArray(parsed)) setMessages(parsed);
            } catch { /* ignore */ }
          }
        } catch (error) {
          console.warn('Failed to load dispatch orders', error);
        }
      }

      setHasLoadedStoredData(true);
    })();
  }, [currentUser?.id]);

  useEffect(() => {
    if (!hasLoadedStoredData) {
      return;
    }

    AsyncStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders)).catch(error => {
      console.warn('Failed to save dispatch orders', error);
    });
  }, [hasLoadedStoredData, orders]);

  useEffect(() => {
    if (!hasLoadedStoredData) {
      return;
    }

    AsyncStorage.setItem(MANAGEMENT_RECORDS_STORAGE_KEY, JSON.stringify(managementRecords)).catch(error => {
      console.warn('Failed to save management records', error);
    });
  }, [hasLoadedStoredData, managementRecords]);

  useEffect(() => {
    if (!hasLoadedStoredData) return;
    AsyncStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(messages)).catch(() => {});
  }, [hasLoadedStoredData, messages]);

  const createOrder = (input: CreateDispatchOrderInput) => {
    let createdOrder: DispatchOrder | undefined;
    let managementRecord: ManagementRecord | undefined;
    let ordersSnapshot: DispatchOrder[] = [];
    let recordsSnapshot: ManagementRecord[] = [];

    setOrders(prevOrders => {
      ordersSnapshot = prevOrders;
      createdOrder = {
        ...input,
        id: generateOrderId(prevOrders),
        status: 'OPEN',
        priority: input.priority ?? '一般',
        etaMinutes: input.etaMinutes ?? Math.floor(5 + Math.random() * 12),
        distanceKm: input.distanceKm ?? Number((2 + Math.random() * 14).toFixed(1)),
        createdAt: new Date().toISOString(),
        totalFee: normalizeMoney(input.totalFee),
        paymentStatus: input.paymentStatus ?? 'UNPAID',
        customerId: input.customerId ?? (currentUser?.role === 'CUSTOMER' ? currentUser.id : undefined),
        createdByRole: input.createdByRole ?? currentUser?.role,
        createdByUserId: input.createdByUserId ?? currentUser?.id,
      };
      managementRecord = createManagementRecord({
        orderId: createdOrder.id,
        action: 'ORDER_CREATED',
        title: `建立訂單 ${createdOrder.id}`,
        description: `${createdOrder.customerName}｜${createdOrder.serviceType ?? '叫車服務'}｜${formatOrderRoute(createdOrder)}`,
        afterStatus: 'OPEN',
        afterPaymentStatus: createdOrder.paymentStatus,
      }, currentUser);
      return [createdOrder, ...prevOrders];
    });

    if (managementRecord) {
      setManagementRecords(prevRecords => {
        recordsSnapshot = prevRecords;
        return [managementRecord!, ...prevRecords];
      });
    }

    if (isApiMode && createdOrder) {
      const localId = createdOrder.id;
      apiCreateOrder(createdOrder).then(serverOrder => {
        setOrders(prev => prev.map(o => o.id === localId ? serverOrder : o));
      }).catch(err => {
        console.warn('[dispatch] api createOrder rollback:', err);
        setOrders(ordersSnapshot);
        setManagementRecords(recordsSnapshot);
        Alert.alert('建立訂單失敗', err instanceof Error ? err.message : '請稍後再試');
      });
    }

    return createdOrder!;
  };

  const acceptOrder = (orderId: string) => {
    let didAccept = false;
    let managementRecord: ManagementRecord | undefined;
    let ordersSnapshot: DispatchOrder[] = [];
    let recordsSnapshot: ManagementRecord[] = [];

    setOrders(prevOrders => {
      ordersSnapshot = prevOrders;
      const hasActiveOrder = prevOrders.some(order => (
        order.driverId === currentDriverId && ['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'].includes(order.status)
      ));
      const targetOrder = prevOrders.find(order => order.id === orderId);

      if (!targetOrder || targetOrder.status !== 'OPEN' || hasActiveOrder) {
        return prevOrders;
      }

      didAccept = true;
      const acceptedAt = new Date().toISOString();
      managementRecord = createManagementRecord({
        orderId: targetOrder.id,
        action: 'ORDER_ACCEPTED',
        title: `司機接單 ${targetOrder.id}`,
        description: `${currentUser?.name ?? '司機'} 接下 ${targetOrder.customerName} 的訂單｜${formatOrderRoute(targetOrder)}`,
        beforeStatus: targetOrder.status,
        afterStatus: 'ASSIGNED',
      }, currentUser);
      return prevOrders.map(order => (
        order.id === orderId
          ? { ...order, status: 'ASSIGNED', driverId: currentDriverId, driverName: currentUser?.name, acceptedAt }
          : order
      ));
    });

    if (managementRecord) {
      setManagementRecords(prevRecords => {
        recordsSnapshot = prevRecords;
        return [managementRecord!, ...prevRecords];
      });
    }

    if (isApiMode && didAccept) {
      apiAcceptOrder(orderId).then(serverOrder => {
        setOrders(prev => prev.map(o => o.id === orderId ? serverOrder : o));
      }).catch(err => {
        console.warn('[dispatch] api acceptOrder rollback:', err);
        setOrders(ordersSnapshot);
        setManagementRecords(recordsSnapshot);
        Alert.alert('接單失敗', err instanceof Error ? err.message : '請稍後再試');
      });
    }

    return didAccept;
  };

  const advanceOrder = (orderId: string) => {
    let resolvedNextStatus: DispatchStatus = 'OPEN';
    let managementRecord: ManagementRecord | undefined;
    let didAdvance = false;
    let ordersSnapshot: DispatchOrder[] = [];
    let recordsSnapshot: ManagementRecord[] = [];

    setOrders(prevOrders => {
      ordersSnapshot = prevOrders;
      const currentOrder = prevOrders.find(order => order.id === orderId);

      if (!currentOrder) {
        return prevOrders;
      }

      // 守護：已完成/已取消的訂單不可再推進
      if (currentOrder.status === 'COMPLETED' || currentOrder.status === 'CANCELLED') {
        resolvedNextStatus = currentOrder.status;
        return prevOrders;
      }

      didAdvance = true;

      const currentIndex = STATUS_STEPS.indexOf(currentOrder.status);
      const nextStatus: DispatchStatus = currentIndex >= 0
        ? STATUS_STEPS[Math.min(currentIndex + 1, STATUS_STEPS.length - 1)]
        : currentOrder.status;
      resolvedNextStatus = nextStatus;

      return prevOrders.map(order => {
        if (order.id !== orderId) {
          return order;
        }

        // 信用卡/ATM → 完成自動扣款 PAID；現金 → 保持 UNPAID，等待司機手動確認
        const isElectronicPayment = ['信用卡', 'ATM'].includes(order.paymentMethod);
        const completedPaymentStatus = isElectronicPayment ? 'PAID' : order.paymentStatus;
        const nextPaymentStatus = nextStatus === 'COMPLETED' ? completedPaymentStatus : order.paymentStatus;
        managementRecord = createManagementRecord({
          orderId: order.id,
          action: 'STATUS_ADVANCED',
          title: `${STATUS_LABELS[order.status]} → ${STATUS_LABELS[nextStatus]}`,
          description: `${order.customerName}｜${formatOrderRoute(order)}`,
          beforeStatus: order.status,
          afterStatus: nextStatus,
          beforePaymentStatus: order.paymentStatus,
          afterPaymentStatus: nextPaymentStatus,
        }, currentUser);

        return {
          ...order,
          status: nextStatus,
          driverId: order.driverId ?? currentDriverId,
          driverName: order.driverName ?? currentUser?.name,
          acceptedAt: order.acceptedAt ?? new Date().toISOString(),
          completedAt: nextStatus === 'COMPLETED' ? new Date().toISOString() : order.completedAt,
          paymentStatus: nextPaymentStatus,
        };
      });
    });

    if (managementRecord) {
      setManagementRecords(prevRecords => {
        recordsSnapshot = prevRecords;
        return [managementRecord!, ...prevRecords];
      });
    }

    if (isApiMode && didAdvance) {
      apiAdvanceOrder(orderId).then(serverOrder => {
        setOrders(prev => prev.map(o => o.id === orderId ? serverOrder : o));
      }).catch(err => {
        console.warn('[dispatch] api advanceOrder rollback:', err);
        setOrders(ordersSnapshot);
        setManagementRecords(recordsSnapshot);
        Alert.alert('狀態更新失敗', err instanceof Error ? err.message : '請稍後再試');
      });
    }

    return resolvedNextStatus;
  };

  const cancelOrder = (orderId: string, reason?: string) => {
    let managementRecord: ManagementRecord | undefined;
    let didCancel = false;
    let ordersSnapshot: DispatchOrder[] = [];
    let recordsSnapshot: ManagementRecord[] = [];

    setOrders(prevOrders => {
      ordersSnapshot = prevOrders;
      return prevOrders.map(order => {
        if (order.id !== orderId || order.status === 'COMPLETED' || order.status === 'CANCELLED') {
          return order;
        }

        didCancel = true;

        // 付款狀態決議：乘客未到 → 收取取消費；其他原因 → 已授權/已付款的電子支付需退款
        let nextPaymentStatus = order.paymentStatus;
        if (reason === '乘客未到') {
          nextPaymentStatus = 'CANCEL_FEE';
        } else if (order.paymentStatus === 'AUTHORIZED' || order.paymentStatus === 'PAID') {
          const isElectronicPayment = ['信用卡', 'ATM'].includes(order.paymentMethod);
          if (isElectronicPayment) {
            nextPaymentStatus = 'REFUNDED';
          }
        }

        managementRecord = createManagementRecord({
          orderId: order.id,
          action: 'ORDER_CANCELLED',
          title: `取消訂單 ${order.id}`,
          description: reason ? `取消原因：${reason}` : '訂單已取消',
          beforeStatus: order.status,
          afterStatus: 'CANCELLED',
          beforePaymentStatus: order.paymentStatus,
          afterPaymentStatus: nextPaymentStatus,
        }, currentUser);

        return {
          ...order,
          status: 'CANCELLED',
          cancelledAt: new Date().toISOString(),
          cancellationReason: reason,
          paymentStatus: nextPaymentStatus,
          // 釋放司機鎖：棄單後 driver 需能接新單
          driverId: undefined,
        };
      });
    });

    if (managementRecord) {
      setManagementRecords(prevRecords => {
        recordsSnapshot = prevRecords;
        return [managementRecord!, ...prevRecords];
      });
    }

    if (isApiMode && didCancel) {
      apiCancelOrder(orderId, reason ?? '未提供取消原因').then(serverOrder => {
        setOrders(prev => prev.map(o => o.id === orderId ? serverOrder : o));
      }).catch(err => {
        console.warn('[dispatch] api cancelOrder rollback:', err);
        setOrders(ordersSnapshot);
        setManagementRecords(recordsSnapshot);
        Alert.alert('取消失敗', err instanceof Error ? err.message : '請稍後再試');
      });
    }
  };

  const markOrderPayment = (orderId: string, paymentStatus: PaymentStatus, note?: string) => {
    let didUpdate = false;
    let managementRecord: ManagementRecord | undefined;

    setOrders(prevOrders => prevOrders.map(order => {
      if (order.id !== orderId || order.paymentStatus === paymentStatus) {
        return order;
      }

      didUpdate = true;
      managementRecord = createManagementRecord({
        orderId: order.id,
        action: 'PAYMENT_UPDATED',
        title: `付款狀態更新 ${order.id}`,
        description: note?.trim() || `${order.paymentStatus ? PAYMENT_STATUS_LABELS[order.paymentStatus] : '未付款'} → ${PAYMENT_STATUS_LABELS[paymentStatus]}`,
        beforePaymentStatus: order.paymentStatus,
        afterPaymentStatus: paymentStatus,
      }, currentUser);

      return { ...order, paymentStatus };
    }));

    if (managementRecord) {
      setManagementRecords(prevRecords => [managementRecord!, ...prevRecords]);
    }

    return didUpdate;
  };

  const addAdminOrderNote = (orderId: string, note: string) => {
    const normalizedNote = note.trim();

    if (!normalizedNote) {
      return false;
    }

    let didUpdate = false;
    let managementRecord: ManagementRecord | undefined;

    setOrders(prevOrders => prevOrders.map(order => {
      if (order.id !== orderId) {
        return order;
      }

      didUpdate = true;
      const timestamp = new Date().toLocaleString('zh-TW', { hour12: false });
      const adminNote = `[後台 ${timestamp}] ${normalizedNote}`;
      managementRecord = createManagementRecord({
        orderId: order.id,
        action: 'ADMIN_NOTE',
        title: `新增後台紀錄 ${order.id}`,
        description: normalizedNote,
        afterStatus: order.status,
        afterPaymentStatus: order.paymentStatus,
      }, currentUser);

      return {
        ...order,
        note: [order.note, adminNote].filter(Boolean).join('\n'),
      };
    }));

    if (managementRecord) {
      setManagementRecords(prevRecords => [managementRecord!, ...prevRecords]);
    }

    return didUpdate;
  };

  const getOrderById = (orderId: string) => orders.find(order => order.id === orderId);

  const sendMessage = (orderId: string, text: string): ChatMessage => {
    const msg: ChatMessage = {
      id: `MSG${Date.now()}${Math.floor(Math.random() * 1000)}`,
      orderId,
      senderRole: currentUser?.role ?? 'CUSTOMER',
      senderId: currentUser?.id ?? 'unknown',
      senderName: currentUser?.name ?? '使用者',
      text: text.trim(),
      createdAt: new Date().toISOString(),
    };
    setMessages(prev => [...prev, msg]);
    return msg;
  };

  const getMessagesByOrderId = (orderId: string) =>
    messages.filter(m => m.orderId === orderId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const activeOrder = useMemo(
    () => (currentUser?.role === 'DRIVER' || currentUser?.role === 'ADMIN')
      ? orders.find(order => (
          order.driverId === currentDriverId && ['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'].includes(order.status)
        ))
      : undefined,
    [orders, currentDriverId, currentUser?.role],
  );

  const value = useMemo(() => ({
    orders,
    managementRecords,
    activeOrder,
    createOrder,
    acceptOrder,
    advanceOrder,
    cancelOrder,
    markOrderPayment,
    addAdminOrderNote,
    getOrderById,
    sendMessage,
    getMessagesByOrderId,
  }), [orders, managementRecords, activeOrder, messages, currentUser]);

  return (
    <DispatchContext.Provider value={value}>
      {children}
    </DispatchContext.Provider>
  );
}

export function useDispatchOrders() {
  const context = useContext(DispatchContext);

  if (!context) {
    throw new Error('useDispatchOrders must be used within DispatchProvider');
  }

  return context;
}
