import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Field, goBack, Sheet, T } from '../components/ui';
import { Ink } from '../constants/theme';
import { openPrivacy } from '../lib/links';
import { useAuth } from '../contexts/AuthContext';
import { ApiError } from '../data/api';

export default function RegisterScreen() {
  const { register } = useAuth();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handle = username.trim().toLowerCase().replace(/^@/, '');
  const handleOk = /^[a-z0-9_]{3,24}$/.test(handle);
  const ready = Boolean(name.trim()) && handleOk && email.includes('@') && password.length >= 6;

  async function submit() {
    if (!ready || busy) return;
    setError('');
    setBusy(true);
    try {
      await register({ name: name.trim(), username: handle, email: email.trim().toLowerCase(), password });
      router.replace((redirectTo as any) || '/onboarding');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet close="chevron-back" onClose={() => (router.canGoBack() ? goBack() : router.replace('/'))}
      footer={<Button label="Create account" onPress={submit} busy={busy} disabled={!ready} />}>
      <T as="title">Create your account</T>
      <Field label="Name" value={name} onChangeText={setName} autoComplete="name" autoCapitalize="words" />
      <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username"
        hint="Friends use this to invite you." error={handle && !handleOk ? 'Use 3 to 24 letters, numbers or underscores.' : undefined} />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" hint="Only you can see this." />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" hint="At least 6 characters." error={error} onSubmitEditing={submit} />
      <Pressable accessibilityRole="link" onPress={openPrivacy} style={{ minHeight: 44, justifyContent: 'center' }}>
        <T as="small" color={Ink.soft}>By creating an account you agree to our <T as="small" style={{ textDecorationLine: 'underline' }}>privacy policy</T>.</T>
      </Pressable>
      <Pressable accessibilityRole="link" onPress={() => router.replace({ pathname: '/login', params: redirectTo ? { redirectTo } : {} })} style={{ minHeight: 44, justifyContent: 'center' }}>
        <T color={Ink.soft}>Already have an account? <T as="label">Log in</T></T>
      </Pressable>
    </Sheet>
  );
}
