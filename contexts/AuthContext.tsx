import type { Sign } from '../constants/sky';
import { forgetCircles } from '../hooks/useCircles';
import { forgetDirects } from '../hooks/useDirects';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { API_URL } from '../constants/server';
import { ApiError, AuthUser, changePassword as sendNewPassword, getMe, loginUser, registerUser, resetPassword as sendReset, syncPushToken, updateMe, uploadMedia } from '../data/api';
import { getAuthToken, removeAuthToken, savedUser, saveUser, setAuthToken } from '../data/authStorage';

import { turnOnPush } from '../lib/push';

type AuthContextValue = {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  offline: boolean; // logged in, but the server could not be reached to say who you are
  login: (input: { email: string; password: string }) => Promise<void>;
  register: (input: {
    name: string;
    username: string;
    email: string;
    password: string;
    gradientIndex?: number;
  }) => Promise<void>;
  resetPassword: (input: { email: string; code: string; password: string }) => Promise<void>;
  changePassword: (input: { current: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateUser: (input: { avatarId?: string; photoUri?: string | null; name?: string; bio?: string; username?: string; findable?: boolean; outside?: boolean; sign?: Sign | null; song?: string | null }) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => savedUser<AuthUser>());
  const [isLoading, setIsLoading] = useState(!user);
  const [offline, setOffline] = useState(false);
  useEffect(() => { if (user) saveUser(user); }, [user]);

  const refreshUser = useCallback(async () => {
    const token = await getAuthToken();
    if (!token) {
      setUser(null);
      return;
    }

    try {
      const serverUser = await getMe();
      setUser(serverUser);
      setOffline(false);
      void turnOnPush(false);
    } catch (e) {
      // Only a rejected login signs you out. Bad network should not.
      if (e instanceof ApiError && (e.status === 401 || e.status === 404)) { await removeAuthToken(); setOffline(false); setUser(null); }
      else setOffline(true);
    }
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setIsLoading(false));
  }, [refreshUser]);

  const login = useCallback(async (input: { email: string; password: string }) => {
    const response = await loginUser(input);
    await setAuthToken(response.token);
    setUser(response.user);

    void turnOnPush(true);
  }, []);

  const resetPassword = useCallback(async (input: { email: string; code: string; password: string }) => {
    const response = await sendReset(input);
    await setAuthToken(response.token);
    setUser(response.user);
    void turnOnPush(true);
  }, []);

  // Every other phone is signed out, so this one needs the new login straight away.
  const changePassword = useCallback(async (input: { current: string; password: string }) => {
    const { token } = await sendNewPassword(input);
    await setAuthToken(token);
    void turnOnPush(true);
  }, []);

  const register = useCallback(async (input: {
    name: string;
    username: string;
    email: string;
    password: string;
    gradientIndex?: number;
  }) => {
    const response = await registerUser(input);
    await setAuthToken(response.token);
    setUser(response.user); // setting up asks about notifications, once it has said why
  }, []);

  const logout = useCallback(async () => {
    await syncPushToken(null).catch(() => {}); // stop alerts on this phone
    await removeAuthToken();
    forgetCircles(); forgetDirects();
    setOffline(false);
    setUser(null);
  }, []);

  const updateUser = useCallback(async (input: {
    avatarId?: string;
    photoUri?: string | null;
    name?: string;
    bio?: string;
    username?: string;
    findable?: boolean;
    outside?: boolean;
    sign?: Sign | null;
    song?: string | null;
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
    offline,
    login,
    register, resetPassword, changePassword,
    logout,
    refreshUser,
    updateUser,
  }), [offline, isLoading, login, logout, refreshUser, register, resetPassword, changePassword, updateUser, user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return value;
}
