import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import {
  AccountError,
  currentUserId,
  deleteAccount as deleteAccountOnServer,
  getProfile,
  isSignInAvailable,
  signInWithApple,
  signInWithGoogle,
  signOut as signOutHere,
  updateDisplayName,
  type Profile,
} from '../services/account/accountService';
import { getSupabase } from '../services/supabase/supabaseClient';
import { resetGroupRides } from './useGroupRides';

export type AccountStatus = 'loading' | 'unavailable' | 'signedOut' | 'signedIn';

export interface AccountState {
  status: AccountStatus;
  profile: Profile | null;
  /** Something is under way (signing in, saving, deleting): buttons wait. */
  busy: boolean;
  error: string | null;
}

let state: AccountState = { status: 'loading', profile: null, busy: false, error: null };
const listeners = new Set<() => void>();
let started = false;

function set(next: Partial<AccountState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function message(error: unknown): string {
  return error instanceof AccountError ? error.message : 'Algo ha fallado. Vuelve a intentarlo.';
}

/** Reads the saved session and the profile once, and follows sign-outs (an expired session, say). */
async function start() {
  if (started) return;
  started = true;
  const supabase = getSupabase();
  if (!supabase || !(await isSignInAvailable().catch(() => false))) {
    set({ status: 'unavailable' });
    return;
  }
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      set({ status: 'signedOut', profile: null });
      void resetGroupRides();
    }
  });
  try {
    const userId = await currentUserId();
    const profile = userId ? await getProfile(userId) : null;
    // Signed in but without a profile (it failed to save last time): sign in again to create it.
    set(profile ? { status: 'signedIn', profile } : { status: 'signedOut', profile: null });
  } catch (error) {
    // No network: the session is still there; the profile loads on the next try.
    set({ status: 'signedOut', error: message(error) });
  }
}

/** Runs an action with `busy` on and its error, in Spanish, in `error`. */
async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
  if (state.busy) return undefined;
  set({ busy: true, error: null });
  try {
    return await action();
  } catch (error) {
    set({ error: message(error) });
    return undefined;
  } finally {
    set({ busy: false });
  }
}

export const accountActions = {
  signIn: () => run(async () => {
    const profile = await (Platform.OS === 'android' ? signInWithGoogle() : signInWithApple());
    if (profile) set({ status: 'signedIn', profile });
  }),
  rename: (name: string) => run(async () => {
    if (!state.profile) return false;
    set({ profile: await updateDisplayName(state.profile.id, name) });
    return true;
  }),
  signOut: () => run(async () => {
    await signOutHere();
    set({ status: 'signedOut', profile: null });
    await resetGroupRides();
  }),
  deleteAccount: () => run(async () => {
    const deleted = await deleteAccountOnServer();
    if (deleted) {
      set({ status: 'signedOut', profile: null });
      await resetGroupRides();
    }
    return deleted;
  }),
  clearError: () => set({ error: null }),
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The rider's account, only for Quedadas: whether they are signed in, their
 * profile, and the actions. Shared by every screen that uses it.
 */
export function useAccount(): AccountState & typeof accountActions {
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    void start();
  }, []);
  return { ...current, ...accountActions };
}

/** Tests only: back to the first state. */
export function resetAccountForTests() {
  state = { status: 'loading', profile: null, busy: false, error: null };
  started = false;
  listeners.clear();
}
