import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Sheet, T } from '../components/ui';
import CircleForm from '../components/CircleForm';
import PicturePicker, { Picture } from '../components/PicturePicker';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../providers/ToastProvider';

export default function OnboardingScreen() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [step, setStep] = useState<'photo' | 'circle'>('photo');
  const [picture, setPicture] = useState<Picture>({ avatarId: user?.avatarId });
  const [busy, setBusy] = useState(false);
  const chosen = Boolean(picture.avatarId || picture.photoUri);

  async function next() {
    if (!chosen) return setStep('circle');
    setBusy(true);
    try {
      await updateUser(picture);
      setStep('circle');
    } catch (e: any) {
      toast.show(e?.message ?? 'Photo not saved. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (step === 'circle') {
    return <CircleForm title="Start your first circle" onClose={() => router.replace('/(tabs)/circles')}
      onCreated={(id) => { router.replace('/(tabs)/circles'); router.push({ pathname: '/circle/[id]/detail', params: { id, tab: 'People' } }); }} />;
  }
  return (
    <Sheet onClose={null} footer={<Button label={chosen ? 'Save and continue' : 'Continue with initials'} onPress={next} busy={busy} />}>
      <View style={{ gap: 6 }}>
        <T as="title">Hi {user?.name?.split(' ')[0]}. Pick a face.</T>
        <T color={Ink.soft}>It helps your people spot you in a busy chat. You can change it any time.</T>
      </View>
      <PicturePicker user={user} value={picture} onChange={setPicture} />
    </Sheet>
  );
}
