/**
 * "The saved data changed: check the scheduled notices." The storages call
 * requestNotificationSync after writing; the scheduler registers itself as the
 * handler when the app starts (so the storages do not import it: no cycles).
 * Calls while a check runs are merged into one more check at the end.
 */
let handler: (() => Promise<void>) | null = null;
let running: Promise<void> | null = null;
let again = false;

export function setNotificationSyncHandler(next: (() => Promise<void>) | null): void {
  handler = next;
}

export function requestNotificationSync(): Promise<void> {
  if (!handler) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  const run = async (): Promise<void> => {
    do {
      again = false;
      try {
        await handler?.();
      } catch {
        // A failed check is retried with the next change or the next time the app opens.
      }
    } while (again);
  };
  running = run().finally(() => {
    running = null;
  });
  return running;
}
