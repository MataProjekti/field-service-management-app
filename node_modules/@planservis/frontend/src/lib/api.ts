export type Role = 'ADMIN' | 'DISPATCHER' | 'TECHNICIAN' | 'CLIENT';

export interface AuthUser {
  id: number;
  companyId: number;
  clientId: number | null;
  email: string;
  fullName: string;
  role: Role;
  technicianId: number | null;
  phone?: string | null;
  avatarColor?: string | null;
  clientName?: string | null;
  lastLoginAt?: string | null;
}

export interface Company {
  id: number;
  name: string;
  legalName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  taxId?: string | null;
  plan: string;
  subscriptionStatus: string;
  taxRate: number;
  invoicePrefix: string;
  logoUrl?: string | null;
  primaryColor?: string | null;
  website?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
}

const TOKEN_KEY = 'ps247.token';

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage may be unavailable */
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  raw?: boolean;
};

export async function api<T = any>(path: string, options: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });

  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok) {
    let message = 'Došlo je do greške. Pokušajte ponovo.';
    let code: string | undefined;
    let details: unknown;
    if (contentType.includes('application/json')) {
      try {
        const payload = await response.json();
        message = payload?.error?.message ?? payload?.message ?? message;
        code = payload?.error?.code;
        details = payload?.error?.details ?? payload?.details;
      } catch {
        /* ignore parse errors */
      }
    }
    throw new ApiError(message, response.status, code, details);
  }

  if (options.raw) return response as unknown as T;
  if (contentType.includes('application/json')) return (await response.json()) as T;
  return (await response.text()) as unknown as T;
}

export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export async function downloadFile(path: string, filename: string) {
  const token = getToken();
  const response = await fetch(path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    let message = 'Dokument nije moguće preuzeti.';
    try {
      const payload = await response.json();
      message = payload?.error?.message ?? message;
    } catch {
      /* ignore */
    }
    throw new ApiError(message, response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function openPdf(path: string) {
  const token = getToken();
  if (!token) return;
  // Fetch first so the bearer token is used, then open the blob in a new tab.
  fetch(path, { headers: { Authorization: `Bearer ${token}` } })
    .then(async (response) => {
      if (!response.ok) throw new Error('PDF nije dostupan.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    })
    .catch(() => {
      window.location.href = path;
    });
}
