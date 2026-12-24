import type { ApiErrorBody, ApiSuccess } from '../types/models';

const BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';
const TOKEN_KEY = 'carrpool_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: Array<{ field: string; issue: string }>) {
    super(message);
  }
  fieldError(field: string) {
    return this.details?.find((d) => d.field === field)?.issue;
  }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<ApiSuccess<T>> {
  const token = tokenStore.get();
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the Carrpool server. Is it running?');
  }
  const json = (await res.json().catch(() => null)) as ApiSuccess<T> | ApiErrorBody | null;
  if (!res.ok || !json || json.success === false) {
    const err = (json as ApiErrorBody | null)?.error;
    if (res.status === 401 && token) {
      tokenStore.clear();
      window.dispatchEvent(new Event('carrpool:unauthorized'));
    }
    throw new ApiError(res.status, err?.code ?? 'ERROR', err?.message ?? `Request failed (${res.status})`, err?.details);
  }
  return json;
}

export const get = <T,>(path: string) => api<T>('GET', path).then((r) => r.data);
export const post = <T,>(path: string, body?: unknown) => api<T>('POST', path, body ?? {}).then((r) => r.data);
export const patch = <T,>(path: string, body: unknown) => api<T>('PATCH', path, body).then((r) => r.data);
export const del = <T,>(path: string) => api<T>('DELETE', path).then((r) => r.data);

export const qs = (params: Record<string, string | number | boolean | undefined | null>) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : '';
};
