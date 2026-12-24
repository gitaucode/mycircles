import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Cover, Field, Sheet, T } from './ui';
import { useAuth } from '../contexts/AuthContext';
import { useCircles } from '../hooks/useCircles';
import { useToast } from '../providers/ToastProvider';
import { Ink } from '../constants/theme';
import { createCircle, setCircleCover } from '../data/api';
import { Circle } from '../data/mockData';

const TYPES: Circle['type'][] = ['Friends', 'Family', 'Campus', 'Work', 'Creators'];

// Used for the first circle and every one after it. Its picture will be the people in it.
export default function CircleForm({ title, onClose, onCreated }: {
  title: string; onClose?: (() => void) | null; onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<Circle['type']>('Friends');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const { user } = useAuth();
  const { refresh } = useCircles();
  const toast = useToast();

  async function choose() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 5], quality: 0.8 });
    if (!result.canceled) setPhoto(result.assets[0].uri);
  }
  async function saveCover() {
    if (!created || !photo) return;
    setBusy(true);
    try {
      await setCircleCover(created, photo);
      await refresh();
      onCreated(created);
    } catch (e: any) {
      toast.show(e?.message ?? 'Cover not saved. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const { id } = await createCircle({ name: name.trim(), type });
      setCreated(id);
      refresh();
    } catch (e: any) {
      setError(e?.message ?? 'Could not create the circle. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <Sheet title="Add a cover photo" onClose={null} footer={
        <View style={{ gap: 8 }}>
          {photo ? <Button label="Use this photo" busy={busy} onPress={saveCover} /> : <Button label="Choose a photo" onPress={choose} />}
          <Button label={photo ? 'Choose another' : 'Skip for now'} kind="glass" disabled={busy} onPress={photo ? choose : () => onCreated(created)} />
        </View>}>
        <View style={s.cover}>
          <Cover circle={{ coverUri: photo ?? undefined, faces: user ? [user as any] : [], gradientIndex: user?.gradientIndex }} />
          <LinearGradient colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.9)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
          <T as="title" style={{ textAlign: 'center' }}>{name.trim()}</T>
        </View>
        <T color={Ink.soft} style={{ textAlign: 'center' }}>A photo of all of you works best. It sets the mood of the whole circle, and anyone in it can change it.</T>
      </Sheet>
    );
  }

  return (
    <Sheet title={title} onClose={onClose} footer={<Button label="Create circle" onPress={submit} busy={busy} disabled={!name.trim()} />}>
      <Field label="Name" value={name} onChangeText={setName} maxLength={40} placeholder="Sunday Lunch Crew" error={error} returnKeyType="done" autoFocus onSubmitEditing={submit} />
      <View style={{ gap: 10 }}>
        <T as="label">Who is it for?</T>
        <View style={s.wrap}>
          {TYPES.map((name) => (
            <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: type === name }} onPress={() => setType(name)}
              style={[s.chip, type === name && { backgroundColor: Ink.text }]}>
              <T as="label" color={type === name ? Ink.white : Ink.text}>{name}</T>
            </Pressable>
          ))}
        </View>
      </View>
      <Pressable accessibilityRole="link" onPress={() => router.replace('/modal/join-circle')} style={{ minHeight: 44, justifyContent: 'center' }}>
        <T color={Ink.muted}>Got an invite? <T as="label">Join a circle instead</T></T>
      </Pressable>
    </Sheet>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cover: { alignSelf: 'center', width: 250, height: 340, borderRadius: 36, overflow: 'hidden', borderWidth: 1, borderColor: Ink.glassEdge, justifyContent: 'flex-end', padding: 22 },
  chip: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: Ink.glass, justifyContent: 'center' },
});
