import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ring from './Ring';
import FoundCircle from './FoundCircle';
import { Button, IconButton, T } from './ui';
import { Ink } from '../constants/theme';
import { Circle } from '../data/mockData';
import { discover, FoundCircle as Found, getCircleDetails, inviteLinkFor } from '../data/api';
import { sendOnWhatsApp, shareInvite } from '../lib/invite';
import { useToast } from '../providers/ToastProvider';

// A new person's way in, one step at a time: a circle, then friends in it, then a first plan.
// It works out the step from what they have really done, and it is gone for good once they finish or close it.
export default function FirstSteps({ me, circles, planned }: { me: string; circles: Circle[]; planned: boolean }) {
  const toast = useToast();
  const key = `first-steps:${me}`;
  const [saved, setSaved] = useState<string | null | undefined>(undefined); // undefined: still looking
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; AsyncStorage.getItem(key).then((v) => live && setSaved(v)).catch(() => live && setSaved(null)); return () => { live = false; }; }, [key]);
  const remember = useCallback((value: 'on' | 'done') => { setSaved(value); AsyncStorage.setItem(key, value).catch(() => {}); }, [key]);

  const step = !circles.length ? 1 : circles.every((c) => c.memberCount < 2) ? 2 : 3;
  // Someone who already had friends here when this arrived is not new, so they never see it.
  const show = saved !== undefined && saved !== 'done' && !(step === 3 && saved !== 'on');
  useEffect(() => { if (saved === null && step < 3) remember('on'); }, [saved, step, remember]);
  useEffect(() => { if (saved === 'on' && step === 3 && planned) remember('done'); }, [saved, step, planned, remember]);
  if (!show || (step === 3 && planned)) return null;

  const alone = circles[0];
  async function invite(way: 'whatsapp' | 'other') {
    setBusy(true);
    try {
      const { inviteToken } = await getCircleDetails(alone.id);
      if (!inviteToken) return router.push({ pathname: '/circle/[id]/detail', params: { id: alone.id, tab: 'People' } });
      const link = inviteLinkFor(inviteToken), other = async () => { if (await shareInvite(alone.name, link) === 'copied') toast.show('Link copied', 'success'); };
      if (way === 'whatsapp') await sendOnWhatsApp(alone.name, link).catch(other); else await other();
    } catch (e: any) { if (e?.name !== 'AbortError') toast.show(e?.message ?? 'That did not work. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  const says = {
    1: { icon: 'people', title: 'Start with your people', text: 'Make a circle for your friends, family or campus crew.' },
    2: { icon: 'paper-plane', title: `Bring people into ${alone?.name}`, text: 'It gets good once two or three friends are in.' },
    3: { icon: 'hand-left', title: 'Now get everyone together', text: 'Say you’re free and see who else is.' },
  }[step] as { icon: any; title: string; text: string };
  return (
    <View style={s.card} accessibilityLabel={`Getting started, step ${step} of 3`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Ring at={step / 3 - 0.08} size={62}><Ionicons name={says.icon} size={23} color={Ink.text} /></Ring>
        <View style={{ flex: 1, gap: 2 }}>
          <T as="heading">{says.title}</T>
          <T color={Ink.soft} style={{ fontSize: 15, lineHeight: 20 }}>{says.text}</T>
        </View>
        <View style={{ alignSelf: 'flex-start', marginTop: -8, marginRight: -10 }}><IconButton icon="close" label="Hide this" size={19} color={Ink.muted} onPress={() => remember('done')} /></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {step === 1 ? <><Button label="Start a circle" onPress={() => router.push('/modal/create-circle')} style={s.go} /><Button label="I have an invite" kind="quiet" onPress={() => router.push('/modal/join-circle')} style={s.go} /></>
          : step === 2 ? <><Button label="Send on WhatsApp" icon="logo-whatsapp" busy={busy} onPress={() => invite('whatsapp')} style={[s.go, { flex: 2 }]} /><Button label="Other" kind="quiet" disabled={busy} onPress={() => invite('other')} style={s.go} /></>
            : <><Button label="I'm free" onPress={() => router.push('/modal/free')} style={s.go} /><Button label="Start a plan" kind="quiet" onPress={() => router.push('/modal/new-plan')} style={s.go} /></>}
      </View>
    </View>
  );
}

// Circles that let themselves be found, for someone who is not in any yet.
export function CirclesToJoin() {
  const [found, setFound] = useState<Found[]>([]);
  useEffect(() => { let live = true; discover('').then((f) => live && setFound(f.circles.filter((c) => c.state !== 'in').slice(0, 3))).catch(() => {}); return () => { live = false; }; }, []);
  if (!found.length) return null;
  return (
    <View style={s.join}>
      <T as="heading">Circles you can ask to join</T>
      {found.map((circle) => <FoundCircle key={circle.id} circle={circle} />)}
      <Button label="See more" kind="quiet" onPress={() => router.push('/discover')} style={{ minHeight: 46 }} />
    </View>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 16, marginTop: 6, marginBottom: 14, padding: 18, gap: 16, borderRadius: 28, backgroundColor: '#1D1B21' },
  go: { flex: 1, minHeight: 48, paddingHorizontal: 10 },
  join: { gap: 16, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 18, borderTopWidth: 1, borderTopColor: '#25232B' },
});
