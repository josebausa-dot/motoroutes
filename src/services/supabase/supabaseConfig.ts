/**
 * Supabase, only for accounts and group rides (Quedadas): the rest of the app
 * works without it and nothing local is uploaded.
 *
 * - EXPO_PUBLIC_SUPABASE_URL: https://<project>.supabase.co
 * - EXPO_PUBLIC_SUPABASE_KEY: the publishable key (sb_publishable_…).
 *
 * The publishable key is meant to be in the app: what each user can read or
 * write is decided by Row Level Security in the database (supabase/migrations).
 * Never put a secret key (sb_secret_…) here.
 */
export interface SupabaseConfig {
  url: string;
  key: string;
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** Null when it is not configured: Quedadas then says it is not available. Expo only inlines these written literally. */
export function readSupabaseConfig(): SupabaseConfig | null {
  const url = clean(process.env.EXPO_PUBLIC_SUPABASE_URL);
  const key = clean(process.env.EXPO_PUBLIC_SUPABASE_KEY);
  if (!url || !key || !/^https:\/\/[^\s/]+$/.test(url.replace(/\/$/, ''))) return null;
  if (key.startsWith('sb_secret_')) return null;
  return { url: url.replace(/\/$/, ''), key };
}
