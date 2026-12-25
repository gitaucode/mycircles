import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Field, goBack, Sheet, T } from '../components/ui';
import { RoundPhoto } from '../components/Ring';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { ApiError, canResetByEmail } from '../data/api';

export default function LoginScreen() {
  const { login } = useAuth();
  const { redirectTo, email: given } = useLocalSearchParams<{ redirectTo?: string; email?: string }>();
  const [email, setEmail] = useState(given ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [canReset, setCanReset] = useState(false);
  useEffect(() => { canResetByEmail().then(setCanReset); }, []);
  const ready = Boolean(email.trim()) && password.length >= 6;

  async function submit() {
    if (!ready || busy) return;
    setError('');
    setBusy(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
      router.replace((redirectTo as any) || '/(tabs)/home');
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? email.includes('@') ? 'That email and password do not match.' : 'That username and password do not match.'
        : e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet solid close="chevron-back" onClose={() => (router.canGoBack() ? goBack() : router.replace('/'))}
      footer={<Button label="Log in" onPress={submit} busy={busy} disabled={!ready} />}>
      <View style={{ alignItems: 'center', gap: 20, paddingBottom: 6 }}>
        <RoundPhoto source={require('../assets/welcome/circle.jpg')} size={132} />
        <T as="title" style={{ textAlign: 'center' }}>Welcome back</T>
      </View>
      <Field label="Email or username" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="password" error={error} onSubmitEditing={submit} returnKeyType="go" />
      {canReset && (
        <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/forgot', params: { ...(email.includes('@') ? { email: email.trim() } : {}), ...(redirectTo ? { redirectTo } : {}) } })} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T as="label">Forgot your password?</T>
        </Pressable>
      )}
      <Pressable accessibilityRole="link" onPress={() => router.replace({ pathname: '/register', params: redirectTo ? { redirectTo } : {} })} style={{ minHeight: 44, justifyContent: 'center' }}>
        <T color={Ink.soft}>New here? <T as="label">Create an account</T></T>
      </Pressable>
    </Sheet>
  );
}
