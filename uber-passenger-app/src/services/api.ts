// Thin REST client for the TW-Go backend (server/).
// Currently optional — the app can keep using AsyncStorage for demo.
// Switch over by importing these helpers in DispatchContext / AuthContext.

import type {
  DispatchOrder,
  ManagementRecord,
  ManagementRecordAction,
  PaymentStatus,
} from '../types/dispatch';

export type ApiUser = {
  id: string;
  username: string;
  name: string;
  role: 'CUSTOMER' | 'DRIVER' | 'ADMIN';
  phone?: string;
  email?: string;
  googleId?: string;
  googlePicture?: string;
};

function resolveDefaultBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (envUrl && envUrl.trim()) return envUrl.trim();
  return 'http://localhost:4000';
}

const DEFAULT_BASE_URL = resolveDefaultBaseUrl();

let baseUrl = DEFAULT_BASE_URL;
let authToken: string | undefined;

export function configureApi(options: { baseUrl?: string; token?: string }) {
  if (options.baseUrl) baseUrl = options.baseUrl.replace(/\/$/, '');
  if (options.token !== undefined) authToken = options.token;
}

export function setAuthToken(token?: string) {
  authToken = token;
}

export function getApiBaseUrl() {
  return baseUrl;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const text = await res.text();
  const payload = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const message = payload?.error || `HTTP ${res.status}`;
    throw new Error(message);
  }
  return payload as T;
}

// ---- Auth -------------------------------------------------------------------
export async function login(username: string, password: string) {
  const result = await request<{ token: string; user: ApiUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  authToken = result.token;
  return result;
}

export async function loginWithGoogle(idToken: string) {
  const result = await request<{ token: string; user: ApiUser }>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
  authToken = result.token;
  return result;
}

export async function fetchCurrentUser() {
  return request<ApiUser>('/api/auth/me');
}

// ---- Orders -----------------------------------------------------------------
export function listOrders() {
  return request<DispatchOrder[]>('/api/orders');
}

export function getOrder(id: string) {
  return request<DispatchOrder>(`/api/orders/${encodeURIComponent(id)}`);
}

export function createOrder(order: Partial<DispatchOrder>) {
  return request<DispatchOrder>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(order),
  });
}

export function acceptOrder(id: string, driverId?: string) {
  return request<DispatchOrder>(`/api/orders/${encodeURIComponent(id)}/accept`, {
    method: 'POST',
    body: JSON.stringify({ driverId }),
  });
}

export function advanceOrder(id: string) {
  return request<DispatchOrder>(`/api/orders/${encodeURIComponent(id)}/advance`, {
    method: 'POST',
  });
}

export function cancelOrder(id: string, reason: string) {
  return request<DispatchOrder>(`/api/orders/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function updatePayment(id: string, paymentStatus: PaymentStatus, note?: string) {
  return request<DispatchOrder>(`/api/orders/${encodeURIComponent(id)}/payment`, {
    method: 'POST',
    body: JSON.stringify({ paymentStatus, note }),
  });
}

export function addAdminNote(id: string, note: string) {
  return request<{ ok: true }>(`/api/orders/${encodeURIComponent(id)}/notes`, {
    method: 'POST',
    body: JSON.stringify({ note }),
  });
}

// ---- Records ----------------------------------------------------------------
export function listRecords(filters: { action?: ManagementRecordAction; orderId?: string; limit?: number } = {}) {
  const params = new URLSearchParams();
  if (filters.action) params.set('action', filters.action);
  if (filters.orderId) params.set('orderId', filters.orderId);
  if (filters.limit) params.set('limit', String(filters.limit));
  const qs = params.toString();
  return request<ManagementRecord[]>(`/api/records${qs ? `?${qs}` : ''}`);
}

export function checkHealth() {
  return request<{ ok: boolean; time: string }>('/api/health');
}
