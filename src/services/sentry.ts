import * as Sentry from '@sentry/react-native';
import { scrubBreadcrumb, scrubEvent } from './sentryPrivacy';

/**
 * Crash reporting with Sentry (P2.6). Imported from index.ts so it starts before
 * the app renders. The DSN only lets the app send events to this project; it is
 * public by design and is not a secret.
 * This public copy carries a placeholder, so its builds report nowhere.
 */
const SENTRY_DSN =
  'https://00000000000000000000000000000000@o0.ingest.de.sentry.io/0';

Sentry.init({
  dsn: SENTRY_DSN,
  // Only release builds report; in development errors show in the console as usual.
  enabled: !__DEV__,
  // No personal data: no IP, cookies or user added by the SDK.
  sendDefaultPii: false,
  // Diagnostics only: no performance tracing, session replay, screenshots or view hierarchy.
  tracesSampleRate: 0,
  attachScreenshot: false,
  attachViewHierarchy: false,
  enableCaptureFailedRequests: false,
  beforeSend: (event) => scrubEvent(event),
  beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
});

export { Sentry };
