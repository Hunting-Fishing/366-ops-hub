import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from './supabase';

export const OPS_API_URL = `${SUPABASE_URL}/functions/v1/ops-hub-api`;

export class OpsApiError extends Error {
  status: number;
  code?: string;
  email?: string;

  constructor(message: string, status: number, code?: string, email?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.email = email;
  }
}

export async function callOpsApi<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new OpsApiError('Please sign in first.', 401, 'missing_token');
  }

  const res = await fetch(OPS_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action, payload }),
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    const errCode = typeof parsed.error === 'string' ? parsed.error : undefined;
    const errEmail = typeof parsed.email === 'string' ? parsed.email : undefined;
    throw new OpsApiError(
      errCode || `Request failed (${res.status})`,
      res.status,
      errCode,
      errEmail
    );
  }

  return parsed as T;
}
