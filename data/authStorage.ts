import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'my_circles_auth_token';

function canUseWebStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export async function getAuthToken() {
  if (Platform.OS === 'web') {
    return canUseWebStorage() ? window.localStorage.getItem(TOKEN_KEY) : null;
  }

  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setAuthToken(token: string) {
  if (Platform.OS === 'web') {
    if (canUseWebStorage()) {
      window.localStorage.setItem(TOKEN_KEY, token);
    }
    return;
  }

  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function removeAuthToken() {
  saveUser(null);
  if (Platform.OS === 'web') {
    if (canUseWebStorage()) {
      window.localStorage.removeItem(TOKEN_KEY);
    }
    return;
  }

  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

// Who was here last, read before the first screen is drawn, so the app opens straight on the feed instead of asking the server who you are first.
const USER_KEY = 'my_circles_user';
export function savedUser<T>(): T | null {
  try {
    const web = Platform.OS === 'web', read = (key: string) => (web ? window.localStorage.getItem(key) : SecureStore.getItem(key));
    const value = read(TOKEN_KEY) && read(USER_KEY);
    return value ? JSON.parse(value) : null;
  } catch { return null; }
}
export function saveUser(user: unknown) {
  try {
    const value = user ? JSON.stringify(user) : '';
    if (Platform.OS === 'web') window.localStorage.setItem(USER_KEY, value); else SecureStore.setItem(USER_KEY, value);
  } catch { /* only costs a moment next time */ }
}
