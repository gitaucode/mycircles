import { Platform } from 'react-native';
import { syncPushToken } from '../data/api';

// Loaded only on phones: the web version has no push.
const load = () => ({
  N: require('expo-notifications') as typeof import('expo-notifications'),
  Device: require('expo-device') as typeof import('expo-device'),
  Constants: require('expo-constants').default,
});

// True when the phone has not been asked yet, so asking will really show its question.
export async function canAskForPush(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const { N, Device } = load();
    if (!Device.isDevice) return false;
    const now = await N.getPermissionsAsync();
    return !now.granted && now.canAskAgain;
  } catch { return false; }
}

// Runs in the background after logging in: a notification problem must never block anything.
// With `ask` false it only refreshes a phone that already said yes.
export async function turnOnPush(ask: boolean): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const { N, Device, Constants } = load();
    if (!Device.isDevice) return false;
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('default', { name: 'Messages and plans', importance: N.AndroidImportance.MAX, vibrationPattern: [0, 250, 250, 250], lightColor: '#FF5A3C' });
    }
    let { granted } = await N.getPermissionsAsync();
    if (!granted && ask) ({ granted } = await N.requestPermissionsAsync());
    const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
    if (!granted || !projectId) return false;
    await syncPushToken((await N.getExpoPushTokenAsync({ projectId })).data);
    return true;
  } catch (e) {
    console.warn('Could not turn on notifications', e);
    return false;
  }
}
