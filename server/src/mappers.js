// Map between DB row (snake_case) and API/front-end DispatchOrder (camelCase).

const safeJsonParse = (value) => {
  if (!value) return undefined;
  try { return JSON.parse(value); } catch { return undefined; }
};

export function rowToOrder(row) {
  if (!row) return null;
  const pickupCoordinate = row.pickup_lat != null && row.pickup_lng != null
    ? { latitude: row.pickup_lat, longitude: row.pickup_lng } : undefined;
  const dropoffCoordinate = row.dropoff_lat != null && row.dropoff_lng != null
    ? { latitude: row.dropoff_lat, longitude: row.dropoff_lng } : undefined;
  return {
    id: row.id,
    date: row.date,
    time: row.time,
    scheduledAt: row.scheduled_at ?? undefined,
    packageId: row.package_id ?? undefined,
    serviceType: row.service_type ?? undefined,
    pickupCoordinate,
    dropoffCoordinate,
    people: row.people,
    amount: row.amount,
    pickup: row.pickup,
    additionalPickups: safeJsonParse(row.additional_pickups),
    dropoff: row.dropoff,
    note: row.note ?? undefined,
    status: row.status,
    priority: row.priority,
    etaMinutes: row.eta_minutes,
    distanceKm: row.distance_km,
    createdAt: row.created_at,
    acceptedAt: row.accepted_at ?? undefined,
    completedAt: row.completed_at ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    cancellationReason: row.cancellation_reason ?? undefined,
    driverId: row.driver_id ?? undefined,
    customerId: row.customer_id ?? undefined,
    createdByRole: row.created_by_role ?? undefined,
    createdByUserId: row.created_by_user_id ?? undefined,
    totalFee: row.total_fee,
    collectFromCustomer: row.collect_from_customer,
    vendorFee: row.vendor_fee,
    tax: row.tax,
    driverNet: row.driver_net,
    rebateBankCode: row.rebate_bank_code ?? undefined,
    rebateBankAccount: row.rebate_bank_account ?? undefined,
    customerName: row.customer_name,
    phone: row.phone,
    email: row.email ?? undefined,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status ?? undefined,
    flightNumber: row.flight_number ?? undefined,
  };
}

export function orderToRow(order) {
  return {
    id: order.id,
    date: order.date,
    time: order.time,
    scheduled_at: order.scheduledAt ?? null,
    package_id: order.packageId ?? null,
    service_type: order.serviceType ?? null,
    pickup_lat: order.pickupCoordinate?.latitude ?? null,
    pickup_lng: order.pickupCoordinate?.longitude ?? null,
    dropoff_lat: order.dropoffCoordinate?.latitude ?? null,
    dropoff_lng: order.dropoffCoordinate?.longitude ?? null,
    people: order.people ?? 1,
    amount: order.amount ?? 0,
    pickup: order.pickup,
    additional_pickups: order.additionalPickups ? JSON.stringify(order.additionalPickups) : null,
    dropoff: order.dropoff,
    note: order.note ?? null,
    status: order.status,
    priority: order.priority ?? '一般',
    eta_minutes: order.etaMinutes ?? 0,
    distance_km: order.distanceKm ?? 0,
    created_at: order.createdAt,
    accepted_at: order.acceptedAt ?? null,
    completed_at: order.completedAt ?? null,
    cancelled_at: order.cancelledAt ?? null,
    cancellation_reason: order.cancellationReason ?? null,
    driver_id: order.driverId ?? null,
    customer_id: order.customerId ?? null,
    created_by_role: order.createdByRole ?? null,
    created_by_user_id: order.createdByUserId ?? null,
    total_fee: order.totalFee ?? '0',
    collect_from_customer: order.collectFromCustomer ?? '0',
    vendor_fee: order.vendorFee ?? '0',
    tax: order.tax ?? '0',
    driver_net: order.driverNet ?? '0',
    rebate_bank_code: order.rebateBankCode ?? null,
    rebate_bank_account: order.rebateBankAccount ?? null,
    customer_name: order.customerName,
    phone: order.phone,
    email: order.email ?? null,
    payment_method: order.paymentMethod,
    payment_status: order.paymentStatus ?? null,
    flight_number: order.flightNumber ?? null,
  };
}

export function rowToRecord(row) {
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id ?? undefined,
    action: row.action,
    title: row.title,
    description: row.description,
    createdAt: row.created_at,
    actorId: row.actor_id ?? undefined,
    actorName: row.actor_name,
    actorRole: row.actor_role ?? undefined,
    beforeStatus: row.before_status ?? undefined,
    afterStatus: row.after_status ?? undefined,
    beforePaymentStatus: row.before_payment_status ?? undefined,
    afterPaymentStatus: row.after_payment_status ?? undefined,
  };
}
