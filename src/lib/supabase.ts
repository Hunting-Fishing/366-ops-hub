import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://ujkizgblscqcejghxemb.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_9eZccnz6wgyXyv041jaR5A_TVgX4QV3';
export const OPS_BUCKET = 'ops-hub-attachments';
export const SUPABASE_API_SETTINGS_URL =
  'https://supabase.com/dashboard/project/ujkizgblscqcejghxemb/settings/api';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  db: {
    schema: 'ops_hub',
  },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export function isSchemaNotExposedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; message?: string };
  return (
    record.code === 'PGRST106' ||
    (typeof record.message === 'string' && record.message.includes('Invalid schema'))
  );
}

export function formatMoney(amount: number, currency: 'PHP' | 'USD' = 'PHP'): string {
  const symbol = currency === 'PHP' ? '₱' : '$';
  return `${symbol}${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function toInputDate(iso: string | null | undefined): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  return iso.slice(0, 10);
}
