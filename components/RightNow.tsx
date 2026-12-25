import React, { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Face, T } from './ui';
import { Font, Ink } from '../constants/theme';
import { ActiveMoment, Home, joinFree, rsvpPlan, Upcoming } from '../data/api';
import { soon } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

const FIRST = 3;
const go = (id: string, song?: string) => router.push({ pathname: '/circle/[id]/detail', params: { id, ...(song ? { song } : {}) } });

// `here`: on a circle's own page, so its name goes without saying.
// What your circles are up to, in one short list: open cameras, who is free, plans to answer, plans coming up. Nothing on means nothing shown.
export default function RightNow({ home, coming, cameras, onChange, here }: { home: Home; coming: Upcoming[]; cameras: ActiveMoment[]; onChange: () => Promise<unknown>; here?: boolean }) {
  const toast = useToast();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState('');
  async function act(id: string, work: () => Promise<unknown>) {
    setBusy(id);
    try { await work(); await onChange(); } catch (e: any) { toast.show(e?.message ?? 'That did not work. Try again.', 'error'); } finally { setBusy(''); }
  }
  const icon = (name: any, hot?: boolean) => <View style={[s.icon, hot && { backgroundColor: Ink.accent }]}><Ionicons name={name} size={21} color={Ink.text} /></View>;
  const row = (id: string, left: ReactNode, title: string, note: string, open: (() => void) | undefined, button?: { label: string; press: () => void }) => (
    <View key={id} style={s.row}>
      <Pressable accessibilityRole={open ? 'button' : 'text'} accessibilityLabel={`${title}. ${note}`} disabled={!open} onPress={open} style={({ pressed }) => [s.main, pressed && { opacity: 0.7 }]}>
        {left}
        <View style={{ flex: 1, gap: 1 }}>
          <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{title}</T>
          <T as="small" color={Ink.muted} numberOfLines={1}>{note}</T>
        </View>
      </Pressable>
      {button ? <Button label={button.label} busy={busy === id} disabled={Boolean(busy)} onPress={button.press} style={s.act} /> : open && <Ionicons name="chevron-forward" size={18} color={Ink.muted} />}
    </View>
  );
  const rows = [
    // Once enough people are in, the plan itself is shown instead.
    ...cameras.map((c) => row(c.id, icon(c.phase === 'open' ? 'camera' : 'play', true), c.title, c.phase === 'open' ? 'The camera is open' : 'The photos are out', () => router.push(`/moment/${c.id}`))),
    ...home.free.filter((f) => !f.free!.planId || !(here || coming.some((p) => p.id === f.free!.planId))).map((f) => row(f.id, <Face face={f.from.face} size={44} />, `${f.mine ? 'You are' : `${f.from.name.split(' ')[0]} is`} free${f.text ? `: ${f.text}` : ''}`,
      here ? soon(f.free!.startsAt) : `${soon(f.free!.startsAt)}, ${f.circleName}`, here ? undefined : () => go(f.circleId),
      f.mine || f.free!.going ? undefined : { label: 'Me too', press: () => act(f.id, async () => { const { planId } = await joinFree(f.id, f.circleId, true); if (planId && !f.free!.planId) toast.show("It's on! You have a plan.", 'success'); }) })),
    ...home.plans.map((p) => row(p.id, icon('calendar'), p.title, `${p.when}, ${p.circleName}`, () => go(p.circleId),
      { label: "I'm in", press: () => act(p.id, async () => { await rsvpPlan(p.id, 'in'); go(p.circleId, p.id); }) })),
    // A plan with its camera open is already at the top.
    ...coming.filter((p) => !cameras.some((c) => c.id === p.id)).map((p) => {
      const short = p.needed - p.going, song = short <= 0 && !p.hasSong;
      return row(p.id, icon('calendar-outline'), p.title, `${soon(p.startsAt)}, ${short > 0 ? `${short} more and it's on` : song ? 'pick your song' : p.circleName}`, () => go(p.circleId, song ? p.id : undefined));
    }),
  ];
  if (!rows.length) return null;
  return (
    <View style={[s.card, here && { marginHorizontal: 0 }]}>
      <T as="heading" style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>Right now</T>
      {all ? rows : rows.slice(0, FIRST)}
      {rows.length > FIRST && (
        <Pressable accessibilityRole="button" onPress={() => setAll(!all)} style={s.more}><T as="label" color={Ink.soft} style={{ fontSize: 15 }}>{all ? 'Show less' : `Show all ${rows.length}`}</T></Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { marginHorizontal: 16, paddingBottom: 8, borderRadius: 28, backgroundColor: '#1D1B21' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 62, paddingLeft: 14, paddingRight: 14 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2C2A33' },
  act: { minHeight: 42, paddingHorizontal: 17 },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
