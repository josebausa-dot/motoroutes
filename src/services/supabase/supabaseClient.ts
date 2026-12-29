import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { readSupabaseConfig } from './supabaseConfig';
import { secureSessionStorage } from './secureSessionStorage';

let client: SupabaseClient | null | undefined;

/**
 * The Supabase client, created once; null when Supabase is not configured.
 * The session lives in the Keychain (secureSessionStorage) and its token is
 * refreshed only while the app is in the foreground, as Supabase recommends
 * for React Native (no timers running in the background on the handlebars).
 */
export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const config = readSupabaseConfig();
  if (!config) {
    client = null;
    return client;
  }
  const created = createClient(config.url, config.key, {
    auth: {
      storage: secureSessionStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void created.auth.startAutoRefresh();
    else void created.auth.stopAutoRefresh();
  });
  client = created;
  return client;
}
