import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Cover, Face, Field, Sheet, T } from './ui';
import { useAuth } from '../contexts/AuthContext';
import { useCircles } from '../hooks/useCircles';
import { useToast } from '../providers/ToastProvider';
import { Ink } from '../constants/theme';
import { createCircle, inviteLinkFor, setCircleCover } from '../data/api';
import { sendOnWhatsApp, shareInvite } from '../lib/invite';
import Ring from './Ring';
import Toggle from './Toggle';
import { Circle } from '../data/mockData';

const TYPES: Circle['type'][] = ['Friends', 'Family', 'Campus', 'Work', 'Creators'];

const LIKE: Record<string, string> = { Friends: 'Weekend People', Family: 'Cucu’s House', Campus: 'Hostel Block C', Work: 'Lunch at One', Creators: 'The Studio' };

// Used for the first circle and every one after it: name it, give it a photo, then send the invite.
export default function CircleForm({ title, first, onClose, onCreated }: {
  title: string; first?: boolean; onClose?: (() => void) | null; onCreated: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState<Circle['type']>('Friends');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [inviting, setInviting] = useState(false);
  const [listed, setListed] = useState(false);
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
      refresh();
      setInviting(true);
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
      const { id, inviteToken } = await createCircle({ name: name.trim(), type, listed });
      setLink(inviteLinkFor(inviteToken));
      setCreated(id);
      refresh();
    } catch (e: any) {
      setError(e?.message ?? 'Could not create the circle. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    try { if (await shareInvite(name.trim(), link) === 'copied') toast.show('Link copied', 'success'); }
    catch (e: any) { if (e?.name !== 'AbortError') toast.show('Press and hold the link to copy it.', 'info'); }
  }

  if (created && inviting) {
    return (
      <Sheet solid={first} onClose={null} footer={
        <View style={{ gap: 8 }}>
          <Button label="Send on WhatsApp" icon="logo-whatsapp" onPress={() => { sendOnWhatsApp(name.trim(), link).catch(share); }} />
          <Button label="Share another way" icon="share-outline" kind="glass" onPress={share} />
          <Button label="Go to the circle" kind="glass" onPress={() => onCreated(created)} />
        </View>}>
        <View style={{ alignItems: 'center', gap: 22, paddingTop: 10 }}>
          <Ring at={1} size={210}>
            <View style={{ width: 178, height: 178, borderRadius: 89, overflow: 'hidden' }}>
              <Cover circle={{ coverUri: photo ?? undefined, faces: user ? [user as any] : [], gradientIndex: user?.gradientIndex }} />
            </View>
          </Ring>
          <View style={{ gap: 8 }}>
            <T as="title" style={{ textAlign: 'center' }}>{name.trim()} is ready. Bring your people in.</T>
            <T color={Ink.soft} style={{ textAlign: 'center' }}>Send them this link. Only people who have it can join, and it stops working after 7 days.</T>
          </View>
          <T as="small" selectable style={{ textAlign: 'center' }}>{link}</T>
        </View>
      </Sheet>
    );
  }

  if (created) {
    return (
      <Sheet solid={first} title="Add a cover photo" onClose={null} footer={
        <View style={{ gap: 8 }}>
          {photo ? <Button label="Use this photo" busy={busy} onPress={saveCover} /> : <Button label="Choose a photo" onPress={choose} />}
          <Button label={photo ? 'Choose another' : 'Skip for now'} kind="glass" disabled={busy} onPress={photo ? choose : () => setInviting(true)} />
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
    <Sheet solid={first} title={first ? undefined : title} onClose={first ? null : onClose} footer={
      <View style={{ gap: 8 }}>
        <Button label="Create circle" onPress={submit} busy={busy} disabled={!name.trim()} />
        {first && <Button label="Skip for now" kind="glass" onPress={() => onClose?.()} disabled={busy} />}
      </View>}>
      {first && (
        <View style={{ alignItems: 'center', gap: 22 }}>
          <Ring at={0.92}><Face face={user as any} size={90} /></Ring>
          <View style={{ gap: 8 }}>
            <T as="title" style={{ textAlign: 'center' }}>{title}</T>
            <T color={Ink.soft} style={{ textAlign: 'center' }}>One group of people who belong together. You can have as many as you like.</T>
          </View>
        </View>
      )}
      <Field label="Name" value={name} onChangeText={setName} maxLength={40} placeholder={LIKE[type]} error={error} returnKeyType="done" autoFocus={!first} onSubmitEditing={submit} />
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
      {!first && <Toggle label="Let people find this circle" note={listed ? 'Anyone can see its name and photo and ask to join. You decide who gets in.' : 'Off: only people you invite know it exists.'} on={listed} onChange={setListed} />}
      <Pressable accessibilityRole="link" onPress={() => (first ? router.push('/modal/join-circle') : router.replace('/modal/join-circle'))} style={{ minHeight: 44, justifyContent: 'center' }}>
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
