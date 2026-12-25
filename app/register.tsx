import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, TextInputProps, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Face, Field, goBack, Sheet, T } from '../components/ui';
import Ring from '../components/Ring';
import { Ink } from '../constants/theme';
import { openPrivacy, openRules } from '../lib/links';
import { useAuth } from '../contexts/AuthContext';
import { ApiError, usernameIsFree } from '../data/api';

const STEPS = ['name', 'username', 'email', 'password'] as const;
type Step = (typeof STEPS)[number];

const HANDLE = /^[a-z0-9_]{3,24}$/;
const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const suggest = (name: string) => plain(name).replace(/[^a-z0-9]/g, '').slice(0, 20);
const initialsOf = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? '').join('').toUpperCase();

// A slip here means a reset code would never arrive, so the common ones are caught.
const SLIPS: Record<string, string> = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'outlook.con': 'outlook.com', 'iclod.com': 'icloud.com', 'icloud.con': 'icloud.com' };
const unslip = (email: string) => { const [who, where] = email.split('@'); return where && SLIPS[where] ? `${who}@${SLIPS[where]}` : null; };

// One question at a time. Nothing is saved until the last one.
export default function RegisterScreen() {
  const { register } = useAuth();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const [step, setStep] = useState<Step>('name');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [picked, setPicked] = useState(false); // they typed a username themselves
  const [free, setFree] = useState<'checking' | 'yes' | 'no' | 'unknown'>('unknown');
  const [ideas, setIdeas] = useState<string[]>([]);
  const [email, setEmail] = useState('');
  const [haveAccount, setHaveAccount] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [gradientIndex] = useState(() => Math.floor(Math.random() * 8)); // the colour behind their initials

  const at = STEPS.indexOf(step);
  const handle = username.trim().toLowerCase().replace(/^@/, '');
  const mail = email.trim().toLowerCase();
  const fixed = unslip(mail);
  const good: Record<Step, boolean> = {
    name: Boolean(name.trim()), username: HANDLE.test(handle) && free !== 'no' && free !== 'checking',
    email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail), password: password.length >= 6,
  };

  const back = useCallback(() => {
    setError('');
    if (at > 0) setStep(STEPS[at - 1]);
    else if (router.canGoBack()) goBack();
    else router.replace('/');
    return true;
  }, [at]);
  // The phone's back button goes to the previous question, not out of the form.
  useFocusEffect(useCallback(() => {
    const press = BackHandler.addEventListener('hardwareBackPress', back);
    return () => press.remove();
  }, [back]));

  useEffect(() => {
    if (step !== 'username' || !HANDLE.test(handle)) { setFree('unknown'); setIdeas([]); return; }
    let live = true;
    setFree('checking');
    const timer = setTimeout(() => {
      usernameIsFree(handle).then((r) => { if (live) { setFree(r.available ? 'yes' : 'no'); setIdeas(r.ideas); } })
        .catch(() => { if (live) setFree('unknown'); }); // creating the account checks again
    }, 400);
    return () => { live = false; clearTimeout(timer); };
  }, [handle, step]);

  async function next() {
    if (!good[step] || busy) return;
    setError('');
    if (step === 'name' && !picked) setUsername(suggest(name));
    if (step !== 'password') return setStep(STEPS[at + 1]);
    setBusy(true);
    try {
      await register({ name: name.trim(), username: handle, email: mail, password, gradientIndex });
      router.replace({ pathname: '/onboarding', params: redirectTo ? { redirectTo } : {} });
    } catch (e) {
      const field = e instanceof ApiError ? e.field : undefined;
      if (field === 'email') setHaveAccount(true);
      if (field === 'email' || field === 'username') setStep(field);
      setError(e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection.');
    } finally {
      setBusy(false);
    }
  }

  const box = { style: s.big, onSubmitEditing: next, returnKeyType: 'next', submitBehavior: 'submit', autoFocus: true, quietLabel: true } satisfies TextInputProps & { quietLabel: boolean };
  const first = name.trim().split(/\s+/)[0];
  return (
    <Sheet solid close="chevron-back" onClose={back}
      footer={<Button label={step === 'password' ? 'Create account' : 'Continue'} onPress={next} busy={busy} disabled={!good[step]} />}>
      <View style={{ alignItems: 'center' }}>
        <Ring at={[0.08, 0.22, 0.36, 0.5][at]}>{name.trim() ? <Face face={{ initials: initialsOf(name), gradientIndex }} size={90} />
          : <View style={s.nobody}><Ionicons name="person" size={38} color={Ink.muted} /></View>}</Ring>
      </View>
      {step === 'name' && (
        <View key="name" style={s.ask}>
          <T as="title" style={s.title}>What’s your name?</T>
          <Field {...box} label="Name" value={name} onChangeText={setName} placeholder="Your name" autoComplete="name" autoCapitalize="words" maxLength={60} />
        </View>
      )}
      {step === 'username' && (
        <View key="username" style={s.ask}>
          <T as="title" style={s.title}>Pick a username{first ? `, ${first}` : ''}</T>
          <Field {...box} label="Username" value={username} onChangeText={(t) => { setPicked(true); setError(''); setUsername(t.replace(/\s/g, '')); }} placeholder="username" autoCapitalize="none" autoCorrect={false} autoComplete="username-new" maxLength={25}
            error={handle && !HANDLE.test(handle) ? 'Use 3 to 24 letters, numbers or underscores.' : free === 'no' ? `@${handle} is taken.` : error || undefined}
            hint={free === 'yes' ? `@${handle} is yours if you want it.` : 'Friends use this to find and invite you.'} />
          {free === 'checking' && <ActivityIndicator color={Ink.soft} />}
          {free === 'no' && ideas.length > 0 && (
            <View style={{ gap: 10 }}>
              <T as="small">These are free:</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {ideas.map((idea) => (
                  <Pressable key={idea} accessibilityRole="button" onPress={() => { setPicked(true); setUsername(idea); }} style={s.chip}><T as="label">@{idea}</T></Pressable>
                ))}
              </View>
            </View>
          )}
        </View>
      )}
      {step === 'email' && (
        <View key="email" style={s.ask}>
          <T as="title" style={s.title}>What’s your email?</T>
          <Field {...box} label="Email" value={email} onChangeText={(t) => { setEmail(t); setError(''); setHaveAccount(false); }} placeholder="you@example.com" autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" maxLength={254}
            error={error || undefined} hint="It keeps your account yours. Nobody else sees it." />
          {fixed && <Pressable accessibilityRole="button" onPress={() => setEmail(fixed)} style={s.link}><T>Did you mean <T as="label" color={Ink.accent}>{fixed}</T>?</T></Pressable>}
          {haveAccount && <Button label="Log in instead" kind="quiet" onPress={() => router.replace({ pathname: '/login', params: { email: mail, ...(redirectTo ? { redirectTo } : {}) } })} />}
        </View>
      )}
      {step === 'password' && (
        <View key="password" style={s.ask}>
          <T as="title" style={s.title}>Last one: a password</T>
          <Field {...box} label="Password" value={password} onChangeText={(t) => { setPassword(t); setError(''); }} placeholder="Password" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="new-password" returnKeyType="go" maxLength={200}
            error={error || undefined} hint="At least 6 characters. Longer is safer." />
          <T as="small">By creating an account you confirm that you are 18 or over and agree to our <T as="small" accessibilityRole="link" onPress={openRules} style={{ textDecorationLine: 'underline' }}>community rules</T> and <T as="small" accessibilityRole="link" onPress={openPrivacy} style={{ textDecorationLine: 'underline' }}>privacy policy</T>.</T>
        </View>
      )}
      {step === 'name' && (
        <Pressable accessibilityRole="link" onPress={() => router.replace({ pathname: '/login', params: redirectTo ? { redirectTo } : {} })} style={s.link}>
          <T color={Ink.soft}>Already have an account? <T as="label">Log in</T></T>
        </Pressable>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  ask: { gap: 18 },
  nobody: { width: 90, height: 90, borderRadius: 45, backgroundColor: Ink.wash, alignItems: 'center', justifyContent: 'center' },
  title: { textAlign: 'center' },
  big: { minHeight: 62, fontSize: 21, borderRadius: 20 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: Ink.glass, justifyContent: 'center' },
  link: { minHeight: 44, justifyContent: 'center' },
});
