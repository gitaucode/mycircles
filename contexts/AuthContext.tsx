import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

import { AuthUser, getMe, loginUser, registerUser, syncPushToken, updateMe } from '../data/api';
import { getAuthToken, removeAuthToken, setAuthToken } from '../data/authStorage';

async function registerForPushNotificationsAsync(): Promise<string | null> {
  try {
    const Notifications = require('expo-notifications');
    const Device = require('expo-device');
    const Constants = require('expo-constants').default;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Messages and plans',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#5B35F5',
      });
    }

    if (!Device.isDevice) return null;

    const current = await Notifications.getPermissionsAsync();
    const permission = current.status === 'granted'
      ? current
      : await Notifications.requestPermissionsAsync();
    if (permission.status !== 'granted') return null;

    const projectId = Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;
    if (!projectId) return null;

    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch (error) {
    console.warn('[push] Registration unavailable:', error);
    return null;
  }
}

async function registerAndSyncPushToken() {
  const token = await registerForPushNotificationsAsync();
  if (!token) return;
  try {
    await syncPushToken(token);
  } catch (error) {
    console.warn('[push] Token sync failed:', error);
  }
}

type UserUpdate = {
  avatarId?: string | null;
  photoUri?: string | null;
  name?: string;
  bio?: string;
  username?: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: { name: string; username: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUser: (input: UserUpdate) => Promise<void>;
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
      setUser(await getMe());
    } catch {
      await removeAuthToken();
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
    void registerAndSyncPushToken();
  }, []);

  const register = useCallback(async (input: { name: string; username: string; email: string; password: string }) => {
    const response = await registerUser(input);
    await setAuthToken(response.token);
    setUser(response.user);
    void registerAndSyncPushToken();
  }, []);

  const logout = useCallback(async () => {
    try {
      await syncPushToken(null);
    } catch {
      // A failed cleanup must never prevent local logout.
    }
    await removeAuthToken();
    setUser(null);
  }, []);

  const updateUser = useCallback(async (input: UserUpdate) => {
    const previousUser = user;
    setUser((current) => current ? { ...current, ...input } : current);

    try {
      setUser(await updateMe(input));
    } catch (error) {
      setUser(previousUser);
      throw error;
    }
  }, [user]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isLoading,
    isAuthenticated: Boolean(user),
    login,
    register,
    logout,
    refreshUser,
    updateUser,
  }), [isLoading, login, logout, refreshUser, register, updateUser, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
