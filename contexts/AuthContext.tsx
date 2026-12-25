import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { API_URL } from '../constants/server';
import { ApiError, AuthUser, changePassword as sendNewPassword, getMe, loginUser, registerUser, resetPassword as sendReset, syncPushToken, updateMe, uploadMedia } from '../data/api';
import { getAuthToken, removeAuthToken, setAuthToken } from '../data/authStorage';

import { Platform } from 'react-native';

async function registerForPushNotificationsAsync(): Promise<string | null> {
  let Notifications: any = null;
  let Device: any = null;
  let Constants: any = null;
  
  try {
    Notifications = require('expo-notifications');
    Device = require('expo-device');
    Constants = require('expo-constants').default;
  } catch (e) {
    console.warn('Push notifications not supported in this environment');
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  }

  if (!Device.isDevice) {
    console.warn('Must use physical device for Push Notifications');
    return null;
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;
  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    console.warn('Failed to get push token for push notification!');
    return null;
  }
  
  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
  
  if (!projectId) {
    console.warn('Project ID not found');
    return null;
  }

  try {
    const pushTokenString = (
      await Notifications.getExpoPushTokenAsync({
        projectId,
      })
    ).data;
    return pushTokenString;
  } catch (e: unknown) {
    console.warn(e);
    return null;
  }
}

// Runs in the background: a notification problem must never block logging in.
async function enablePush() {
  if (Platform.OS === 'web') return;
  try {
    const pushToken = await registerForPushNotificationsAsync();
    if (pushToken) await syncPushToken(pushToken);
  } catch (e) {
    console.warn('Could not turn on notifications', e);
  }
}

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: {
    name: string;
    username: string;
    email: string;
    password: string;
  }) => Promise<void>;
  resetPassword: (input: { email: string; code: string; password: string }) => Promise<void>;
  changePassword: (input: { current: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUser: (input: { avatarId?: string; photoUri?: string | null; name?: string; bio?: string; username?: string }) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = await getAuthToken();
    if (!token) {
      setUser(null);
      return;
    }

    try {
      const serverUser = await getMe();
      setUser(serverUser);
      void enablePush();
    } catch (e) {
      // Only a rejected login signs you out. Bad network should not.
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) await removeAuthToken();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setIsLoading(false));
  }, [refreshUser]);

  const login = useCallback(async (input: { email: string; password: string }) => {
    const response = await loginUser(input);
    await setAuthToken(response.token);
    setUser(response.user);

    void enablePush();
  }, []);

  const resetPassword = useCallback(async (input: { email: string; code: string; password: string }) => {
    const response = await sendReset(input);
    await setAuthToken(response.token);
    setUser(response.user);
    void enablePush();
  }, []);

  // Every other phone is signed out, so this one needs the new login straight away.
  const changePassword = useCallback(async (input: { current: string; password: string }) => {
    const { token } = await sendNewPassword(input);
    await setAuthToken(token);
    void enablePush();
  }, []);

  const register = useCallback(async (input: {
    name: string;
    username: string;
    email: string;
    password: string;
  }) => {
    const response = await registerUser(input);
    await setAuthToken(response.token);
    setUser(response.user);

    void enablePush();
  }, []);

  const logout = useCallback(async () => {
    await syncPushToken(null).catch(() => {}); // stop alerts on this phone
    await removeAuthToken();
    setUser(null);
  }, []);

  const updateUser = useCallback(async (input: {
    avatarId?: string;
    photoUri?: string | null;
    name?: string;
    bio?: string;
    username?: string;
  }) => {
    const { photoUri, ...fields } = input;
    const change: Parameters<typeof updateMe>[0] = fields;
    if (photoUri === null) {
      change.photoMediaId = null;
    } else if (photoUri && !photoUri.startsWith(`${API_URL}/media/`)) {
      // A photo just picked on this device: upload it, then point the profile at it.
      change.photoMediaId = (await uploadMedia(photoUri)).id;
    }
    // Errors reach the screen, so it never says "saved" when nothing was.
    setUser(await updateMe(change));
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isLoading,
    isAuthenticated: Boolean(user),
    login,
    register, resetPassword, changePassword,
    logout,
    refreshUser,
    updateUser,
  }), [isLoading, login, logout, refreshUser, register, resetPassword, changePassword, updateUser, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
