import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';

// Tapping a notification opens that chat, also when the app was closed.
export default function NotificationTaps() {
  const { isAuthenticated } = useAuth();
  useEffect(() => {
    if (Platform.OS === 'web' || !isAuthenticated) return;
    let remove = () => {};
    try {
      const Notifications = require('expo-notifications') as typeof import('expo-notifications');
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
      });
      const open = (response: import('expo-notifications').NotificationResponse | null) => {
        const circleId = response?.notification.request.content.data?.circleId;
        const path = response?.notification.request.content.data?.path;
        if (typeof circleId === 'string') router.push(`/circle/${circleId}/chat`);
        else if (typeof path === 'string' && /^\/(happening|post\/[\w-]+)$/.test(path)) router.push(path as any);
      };
      open(Notifications.getLastNotificationResponse());
      Notifications.clearLastNotificationResponse();
      const tap = Notifications.addNotificationResponseReceivedListener(open);
      remove = () => tap.remove();
    } catch (e) { console.warn('Notifications are not available in this build', e); }
    return () => remove();
  }, [isAuthenticated]);
  return null;
}
