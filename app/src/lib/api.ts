// Thin typed client for the Augusto Pay API. Types mirror the API responses.

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080';

export type Method = 'credit' | 'debit' | 'pix';
export type SaleStatus = 'approved' | 'declined' | 'pending' | 'expired' | 'refunded';

export type Merchant = { id: string; store_name: string; cnpj: string; email: string };
export type Session = { token: string; expires_in: number; merchant: Merchant };

export type Sale = {
  id: string;
  amount_cents: number;
  method: Method;
  installments: number;
  status: SaleStatus;
  decline_reason: string | null;
  nsu: string;
  auth_code: string | null;
  pix: { txid: string; br_code: string; expires_at: string } | null;
  created_at: string;
  refunded_at: string | null;
};

export type SalePage = { items: Sale[]; next_cursor: string | null };

export type Dashboard = {
  from: string;
  to: string;
  approved_total_cents: number;
  approved_count: number;
  average_ticket_cents: number;
  refunded_total_cents: number;
  refunded_count: number;
  declined_count: number;
  by_method: { method: Method; total_cents: number; count: number }[];
  by_day: { date: string; total_cents: number; count: number }[];
};

export type Receivables = {
  from: string;
  to: string;
  total_cents: number;
  days: { date: string; total_cents: number; count: number }[];
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setToken(t: string | null) {
  token = t;
}

export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

async function request<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network', 'Sem conexão com o servidor. Confira a internet e tente de novo.');
  }

  if (res.ok) return (await res.json()) as T;

  const data = await res.json().catch(() => null);
  const code: string = data?.error?.code ?? 'unknown';
  const raw: string = data?.error?.message ?? 'Algo deu errado. Tente de novo.';
  // API messages are lowercase sentences; the UI shows them as-is, so capitalize here.
  const message = raw.charAt(0).toUpperCase() + raw.slice(1);
  // A 401 on a logged-in call means the token expired; login itself answers 401 for a wrong password.
  if (res.status === 401 && code === 'unauthorized') onUnauthorized?.();
  throw new ApiError(res.status, code, message);
}

function query(params: Record<string, string | number | undefined | null>): string {
  const q = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
  return q ? `?${q}` : '';
}

export const api = {
  signup: (b: { store_name: string; cnpj: string; email: string; password: string }) =>
    request<Session>('POST', '/v1/auth/signup', b),
  login: (b: { email: string; password: string }) => request<Session>('POST', '/v1/auth/login', b),
  me: () => request<Merchant>('GET', '/v1/me'),
  createSale: (b: { amount_cents: number; method: Method; installments: number }, idempotencyKey: string) =>
    request<Sale>('POST', '/v1/sales', b, { 'idempotency-key': idempotencyKey }),
  sales: (p: { method?: Method; status?: SaleStatus; cursor?: string | null; limit?: number }) =>
    request<SalePage>('GET', `/v1/sales${query(p)}`),
  sale: (id: string) => request<Sale>('GET', `/v1/sales/${encodeURIComponent(id)}`),
  refund: (id: string) => request<Sale>('POST', `/v1/sales/${encodeURIComponent(id)}/refund`),
  simulatePix: (id: string) => request<Sale>('POST', `/v1/sales/${encodeURIComponent(id)}/pix/simulate-payment`),
  dashboard: (from: string, to: string) => request<Dashboard>('GET', `/v1/dashboard${query({ from, to })}`),
  receivables: (from: string, to: string) => request<Receivables>('GET', `/v1/receivables${query({ from, to })}`),
};
