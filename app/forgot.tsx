import React, { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Field, goBack, Sheet, T } from '../components/ui';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { ApiError, forgotPassword } from '../data/api';

const problem = (e: unknown) => (e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection.');

// First your email address, then the code we sent and a new password.
export default function ForgotScreen() {
  const { resetPassword } = useAuth();
  const params = useLocalSearchParams<{ email?: string; redirectTo?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0); // seconds until another code can be asked for
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  const ready = sent ? code.length === 6 && password.length >= 6 : email.includes('@');

  async function send() {
    if (!email.includes('@') || busy) return;
    setBusy(true); setError('');
    try { await forgotPassword(email.trim().toLowerCase()); setSent(true); setCode(''); setWait(60); }
    catch (e) { setError(problem(e)); } finally { setBusy(false); }
  }
  async function save() {
    if (!ready || busy) return;
    setBusy(true); setError('');
    try { await resetPassword({ email: email.trim().toLowerCase(), code, password }); router.replace((params.redirectTo as any) || '/(tabs)/home'); }
    catch (e) { setError(problem(e)); } finally { setBusy(false); }
  }

  return (
    <Sheet solid close="chevron-back" onClose={() => (sent ? (setSent(false), setError('')) : router.canGoBack() ? goBack() : router.replace('/login'))}
      footer={<Button label={sent ? 'Save and log in' : 'Send me a code'} onPress={sent ? save : send} busy={busy} disabled={!ready} />}>
      <T as="title">{sent ? 'Check your email' : 'Forgot your password?'}</T>
      {!sent ? (
        <>
          <T color={Ink.soft}>We will email you a code to choose a new one.</T>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" error={error} onSubmitEditing={send} />
        </>
      ) : (
        <>
          <T color={Ink.soft}>If {email.trim()} has an account, a code with 6 numbers is on its way. It works for 15 minutes. Look in your spam folder too.</T>
          <Field label="Code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" maxLength={7} />
          <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" hint="At least 6 characters." error={error} onSubmitEditing={save} />
          <Pressable accessibilityRole="button" disabled={wait > 0 || busy} onPress={send} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T as="label" color={wait > 0 ? Ink.muted : Ink.text}>{wait > 0 ? `Send another code in ${wait} s` : 'Send another code'}</T>
          </Pressable>
        </>
      )}
    </Sheet>
  );
}
