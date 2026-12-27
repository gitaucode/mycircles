import { Appearance, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';

// Light or dark. Read before anything is drawn, because every colour in the app is set from it.
export type Look = 'phone' | 'light' | 'dark';
const KEY = 'look', web = Platform.OS === 'web';

function saved(): Look {
  try {
    const value = web ? localStorage.getItem(KEY) : SecureStore.getItem(KEY);
    if (value === 'light' || value === 'dark') return value;
  } catch { /* nothing saved, or this browser keeps nothing */ }
  return 'phone';
}
export const look = saved();
export const isLight = look === 'light' || (look === 'phone' && Appearance.getColorScheme() === 'light');

// The app starts again in the new colours.
export async function changeLook(next: Look): Promise<void> {
  if (web) { localStorage.setItem(KEY, next); location.reload(); return; }
  SecureStore.setItem(KEY, next);
  await Updates.reloadAsync();
}
