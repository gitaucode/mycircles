import React, { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Button, Field, goBack, Sheet, T } from '../../components/ui';
import PicturePicker, { Picture } from '../../components/PicturePicker';
import { Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { clearCircleProfile, getCircleDetails, Member, setCircleProfile } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

// Who you are in this one circle.
export default function CircleProfileModal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { refresh } = useCircles();
  const toast = useToast();
  const [me, setMe] = useState<Member | null>(null);
  const [circleName, setCircleName] = useState('');
  const [name, setName] = useState('');
  const [picture, setPicture] = useState<Picture>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getCircleDetails(id).then((circle) => {
      const mine = circle.members.find((m) => m.id === user?.id);
      setCircleName(circle.name);
      if (!mine) return;
      setMe(mine);
      setName(mine.name);
      // Your real photo is not copied in: a separate profile should start separate.
      setPicture(mine.hasCircleProfile ? { avatarId: mine.avatarId, photoUri: mine.photoUri } : { avatarId: mine.avatarId });
    }).catch(() => setError('Could not load this. Check your connection and try again.'));
  }, [id, user?.id]);

  async function finish(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await action();
      await refresh();
      toast.show(message, 'success');
      goBack();
    } catch (e: any) {
      toast.show(e?.message ?? 'Not saved. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!me) return <Sheet title="You in this circle">{error ? <T>{error}</T> : <ActivityIndicator color={Ink.text} />}</Sheet>;
  return (
    <Sheet title={`You in ${circleName}`} footer={<Button label="Save" busy={busy} disabled={!name.trim()} onPress={() => finish(() => setCircleProfile(id, { name: name.trim(), ...picture }), 'Saved for this circle')} />}>
      <T color={Ink.soft}>People here see this name and photo, and not your username or bio. Your other circles do not change.</T>
      <PicturePicker user={{ initials: name.trim().slice(0, 1).toUpperCase() || me.initials, gradientIndex: me.gradientIndex }} value={picture} onChange={setPicture} />
      <Field label="Your name here" value={name} onChangeText={setName} maxLength={40} />
      {me.hasCircleProfile && <Button label="Use my normal profile" kind="glass" disabled={busy} onPress={() => finish(() => clearCircleProfile(id), 'Back to your normal profile')} />}
    </Sheet>
  );
}
