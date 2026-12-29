import { useEffect } from 'react';
import { AppState } from 'react-native';
import { configureNotifications } from '../services/notifications/localNotifications';
import { syncDateNotifications } from '../services/notifications/notificationScheduler';
import { requestNotificationSync, setNotificationSyncHandler } from '../services/notifications/notificationSync';

/**
 * Local notices: shown also with the app open, and checked against the saved
 * data when the app starts and every time it comes back to the front (a date
 * may have passed, a group ride may have changed on the server).
 */
export function useNotificationSetup(): void {
  useEffect(() => {
    configureNotifications();
    setNotificationSyncHandler(() => syncDateNotifications());
    void requestNotificationSync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void requestNotificationSync();
    });
    return () => {
      subscription.remove();
      setNotificationSyncHandler(null);
    };
  }, []);
}
