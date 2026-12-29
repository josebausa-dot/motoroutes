import { useCallback, useEffect, useState } from 'react';
import { getSafetyNoticeStatus } from '../services/safetyNoticeStorage';
import { getWelcomeStatus, setWelcomeStatus, type WelcomeStatus } from '../services/welcomeStorage';
import { setWelcomeReplay, useWelcomeReplay } from './welcomeReplay';

/**
 * What App shows on top of (or instead of) the tabs:
 * - firstRun: the whole welcome, before the tabs mount (so no permission prompt appears early);
 * - safetyUpdate: only the safety screen, because SAFETY_NOTICE_VERSION went up;
 * - replay: the whole welcome again, over the tabs (development only);
 * - none: just the app.
 */
export type WelcomePhase = 'loading' | 'firstRun' | 'safetyUpdate' | 'replay' | 'none';

/**
 * The rule. Installs from before the welcome have no welcome record but did
 * accept the safety notice: they skip the welcome. A welcome left halfway
 * ("started") opens again from the beginning.
 */
export function welcomePhaseFor(
  welcome: WelcomeStatus | null,
  safety: 'current' | 'outdated' | 'never',
): Exclude<WelcomePhase, 'loading' | 'replay'> {
  if (welcome === 'started') return 'firstRun';
  if (welcome === null && safety === 'never') return 'firstRun';
  return safety === 'current' ? 'none' : 'safetyUpdate';
}

/** Reads both records once at launch and says what to show; finish() closes it for good. */
export function useWelcomeGate() {
  const [phase, setPhase] = useState<WelcomePhase>('loading');
  const replay = useWelcomeReplay();

  useEffect(() => {
    let isActive = true;
    Promise.all([
      getWelcomeStatus().catch(() => null),
      getSafetyNoticeStatus().catch(() => 'never' as const),
    ]).then(([welcome, safety]) => {
      if (!isActive) return;
      const next = welcomePhaseFor(welcome, safety);
      setPhase(next);
      // Remembered so that closing the app halfway through opens the welcome again.
      if (next === 'firstRun') setWelcomeStatus('started').catch(() => undefined);
    });
    return () => {
      isActive = false;
    };
  }, []);

  const finish = useCallback(() => {
    setWelcomeReplay(false);
    setPhase('none');
    // If saving fails, the welcome simply shows again on the next launch.
    setWelcomeStatus('completed').catch(() => undefined);
  }, []);

  return { phase: replay && phase === 'none' ? 'replay' : phase, finish };
}
