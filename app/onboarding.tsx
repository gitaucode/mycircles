import React, { useCallback, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Face, Sheet, T } from '../components/ui';
import CircleForm from '../components/CircleForm';
import PicturePicker, { Picture } from '../components/PicturePicker';
import Ring from '../components/Ring';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { canAskForPush, turnOnPush } from '../lib/push';
import { useToast } from '../providers/ToastProvider';

const ALERTS = [
  { icon: 'chatbubble-outline', text: 'Someone writes in one of your circles' },
  { icon: 'hand-left-outline', text: 'A friend says they’re free' },
  { icon: 'images-outline', text: 'Your plan’s photos open at nine' },
] as const;

// After signing up: a face, then notifications (phones only), then a first circle.
// People who came from an invite already have a circle waiting, so they skip the last one.
export default function OnboardingScreen() {
  const { user, updateUser } = useAuth();
  const { redirectTo } = useLocalSearchParams<{ redirectTo?: string }>();
  const toast = useToast();
  const [step, setStep] = useState<'photo' | 'alerts' | 'circle'>('photo');
  const [picture, setPicture] = useState<Picture>({ avatarId: user?.avatarId, photoUri: user?.photoUri });
  const [busy, setBusy] = useState(false);
  const chosen = Boolean(picture.avatarId || picture.photoUri);

  // The account exists now, so the back button must not return to the sign-up questions.
  useFocusEffect(useCallback(() => {
    const press = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => press.remove();
  }, []));

  const home = () => router.replace('/(tabs)/home');
  const finish = () => (redirectTo ? router.replace(redirectTo as any) : setStep('circle'));

  async function savePhoto(skip = false) {
    setBusy(true);
    try {
      if (chosen && !skip) await updateUser(picture);
      if (await canAskForPush()) setStep('alerts');
      else { void turnOnPush(false); finish(); }
    } catch (e: any) {
      toast.show(e?.message ?? 'Photo not saved. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  }
  async function allow() {
    setBusy(true);
    await turnOnPush(true);
    setBusy(false);
    finish();
  }

  if (step === 'circle') {
    return <CircleForm first title="Now, your first circle" onClose={home} onCreated={(id) => { home(); router.push(`/circle/${id}/chat`); }} />;
  }
  if (step === 'alerts') {
    return (
      <Sheet solid onClose={null} footer={
        <View style={{ gap: 8 }}>
          <Button label="Turn on notifications" onPress={allow} busy={busy} />
          <Button label="Not now" kind="glass" onPress={finish} disabled={busy} />
        </View>}>
        <View style={{ alignItems: 'center' }}><Ring at={0.8}><Face face={{ ...user, ...picture } as any} size={90} /></Ring></View>
        <View style={{ gap: 8 }}>
          <T as="title" style={{ textAlign: 'center' }}>Don’t miss the plan</T>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>We’ll let you know when:</T>
        </View>
        <View style={s.list}>
          {ALERTS.map(({ icon, text }) => (
            <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Ionicons name={icon} size={22} color={Ink.accent} />
              <T style={{ flex: 1 }}>{text}</T>
            </View>
          ))}
        </View>
      </Sheet>
    );
  }
  return (
    <Sheet solid onClose={null} footer={
      <View style={{ gap: 8 }}>
        <Button label="Continue" onPress={() => savePhoto()} busy={busy} disabled={!chosen} />
        <Button label="Skip for now" kind="glass" onPress={() => savePhoto(true)} disabled={busy} />
      </View>}>
      <View style={{ gap: 6, paddingTop: 10 }}>
        <T as="title" style={{ textAlign: 'center' }}>You’re in, {user?.name?.split(' ')[0]}</T>
        <T color={Ink.soft} style={{ textAlign: 'center' }}>Add a photo so your people can spot you in a busy chat.</T>
      </View>
      <PicturePicker user={user} value={picture} onChange={setPicture} frame={(face) => <Ring at={0.66} size={170}>{face}</Ring>} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  list: { gap: 20, backgroundColor: Ink.raised, borderRadius: 26, padding: 22 },
});
