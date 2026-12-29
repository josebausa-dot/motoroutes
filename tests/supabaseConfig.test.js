import { readSupabaseConfig } from '../src/services/supabase/supabaseConfig';

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

test('reads the URL and the publishable key; never a secret key', () => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://abc.supabase.co/';
  process.env.EXPO_PUBLIC_SUPABASE_KEY = ' sb_publishable_123 ';
  expect(readSupabaseConfig()).toEqual({ url: 'https://abc.supabase.co', key: 'sb_publishable_123' });

  process.env.EXPO_PUBLIC_SUPABASE_KEY = 'sb_secret_123';
  expect(readSupabaseConfig()).toBeNull();
  process.env.EXPO_PUBLIC_SUPABASE_KEY = 'sb_publishable_123';
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'http://abc.supabase.co';
  expect(readSupabaseConfig()).toBeNull();
  delete process.env.EXPO_PUBLIC_SUPABASE_URL;
  expect(readSupabaseConfig()).toBeNull();
});
