import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Cluster, Cover, Face, T, OnPhoto } from './ui';
import { Font, Night as Ink } from '../constants/theme';
import { ActiveMoment, Home, joinFree, rsvpPlan, Upcoming } from '../data/api';
import { Circle } from '../data/mockData';
import { plainLinks, soon } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

export type Now = { home: Home; coming: Upcoming[]; cameras: ActiveMoment[] };
type News = { id: string; icon: keyof typeof Ionicons.glyphMap; text: string; when?: string; hot?: boolean; open: () => void; button?: { label: string; press: () => Promise<unknown> } };

const day = (iso: string) => soon(iso).replace(/^(Tonight|Today), /, '$1 ');
// What is on in one circle, the most pressing first: an open camera, something to answer, photos to watch, then what is coming.
export function newsOf(circle: Circle, now: Now | null, toast: (words: string) => void): News[] {
  if (!now) return [];
  const here = <X extends { circleId: string }>(list: X[]) => list.filter((x) => x.circleId === circle.id);
  const page = (song?: string) => router.push({ pathname: '/circle/[id]/detail', params: { id: circle.id, ...(song ? { song } : {}) } });
  const cameras = here(now.cameras), coming = here(now.coming);
  const camera = (c: ActiveMoment): News => ({ id: c.id, icon: c.phase === 'open' ? 'camera' : 'play', hot: true, text: `${c.title}, ${c.phase === 'open' ? 'camera open' : 'photos are out'}`, open: () => router.push(`/moment/${c.id}`) });
  return [
    ...cameras.filter((c) => c.phase === 'open').map(camera),
    // Once enough people are in, the plan itself is shown instead.
    ...here(now.home.free).filter((f) => !f.free!.planId || !coming.some((p) => p.id === f.free!.planId)).map((f): News => ({
      id: f.id, icon: 'hand-left', text: f.text ? `${f.mine ? 'You' : f.from.name.split(' ')[0]}: ${f.text}` : f.mine ? 'You are free' : `${f.from.name.split(' ')[0]} is free`, when: day(f.free!.startsAt), open: () => page(),
      button: f.mine || f.free!.going ? undefined : { label: 'Me too', press: async () => { const { planId } = await joinFree(f.id, circle.id, true); if (planId && !f.free!.planId) toast("It's on! You have a plan."); } },
    })),
    ...here(now.home.plans).map((p): News => ({ id: p.id, icon: 'calendar', text: p.title, when: p.when, open: () => page(), button: { label: "I'm in", press: async () => { await rsvpPlan(p.id, 'in'); page(p.id); } } })),
    ...cameras.filter((c) => c.phase !== 'open').map(camera),
    ...coming.filter((p) => !cameras.some((c) => c.id === p.id)).map((p): News => ({ id: p.id, icon: 'calendar', text: p.title, when: day(p.startsAt), open: () => page() })),
  ];
}

// One circle, filling the screen, with three things on it: what is on, its name, and the last thing somebody said.
// The photo opens the circle; the message opens the chat. Everything else is one tap away on the circle's page.
export default function CircleCard({ circle, news, width, height, onChange }: { circle: Circle; news: News[]; width: number; height: number; onChange: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const unread = circle.unreadCount ?? 0, last = circle.talk?.at(-1), alone = circle.memberCount === 1;
  const chat = () => router.push(`/circle/${circle.id}/chat`);
  const first = news[0];
  async function press(work: () => Promise<unknown>) {
    setBusy(true);
    try { await work(); await onChange(); } catch (e: any) { toast.show(e?.message ?? 'That did not work. Try again.', 'error'); } finally { setBusy(false); }
  }
  return (
    <OnPhoto><View style={[s.card, { width, height }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${circle.name}, ${circle.memberCount} ${alone ? 'person' : 'people'}`} onPress={() => router.push(`/circle/${circle.id}/detail`)} style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { opacity: 0.9 }]}>
        <Cover circle={circle.coverUri ? circle : { gradientIndex: circle.gradientIndex }} />
        {!circle.coverUri && height > 340 && <View pointerEvents="none" style={s.crowd}><Cluster faces={circle.faces} size={Math.min(190, height * 0.32)} edge="rgba(255,255,255,0.9)" /></View>}
        <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0.18)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0.55)', 'rgba(10,8,14,0.93)']} locations={[0, 0.3, 0.62, 1]} style={StyleSheet.absoluteFill} />
      </Pressable>
      {first && (
        <View style={s.top} pointerEvents="box-none">
            <Pressable accessibilityRole="button" accessibilityLabel={[first.text, first.when].filter(Boolean).join(', ')} onPress={first.open} style={({ pressed }) => [s.pill, first.hot && { backgroundColor: Ink.accent }, pressed && { opacity: 0.8 }]}>
              <Ionicons name={first.icon} size={17} color={Ink.text} />
              <View style={{ flexShrink: 1 }}>
                <T as="label" numberOfLines={1} style={{ fontSize: 15, lineHeight: 19 }}>{first.text}</T>
                {first.when ? <T as="small" numberOfLines={1} style={{ fontSize: 13, lineHeight: 17 }}>{first.when}</T> : null}
              </View>
            </Pressable>
            {first.button && <Button label={first.button.label} busy={busy} onPress={() => press(first.button!.press)} style={{ minHeight: 40, borderRadius: 24, paddingHorizontal: 16 }} />}
        </View>
      )}
      <View style={s.bottom} pointerEvents="box-none">
        <T as="title" numberOfLines={2} pointerEvents="none" style={{ fontSize: 40, lineHeight: 43, letterSpacing: -1.2, paddingHorizontal: 6 }}>{circle.name}</T>
        {alone ? (
          <Button label="Invite people" onPress={() => router.push({ pathname: '/circle/[id]/detail', params: { id: circle.id, tab: 'People' } })} style={{ minHeight: 56, borderRadius: 28 }} />
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel={`${circle.name} chat${unread ? `, ${unread} new` : ''}${last ? `. ${last.mine ? 'You' : last.name}: ${last.text}` : ''}`} onPress={chat} style={({ pressed }) => [s.say, !last && { paddingLeft: 20 }, pressed && { opacity: 0.85 }]}>
            {last && <Face face={last.face} size={40} />}
            <T color={Ink.white} numberOfLines={1} style={{ flex: 1, ...(unread ? { fontFamily: Font.medium } : null) }}>{last ? plainLinks(last.text) : 'Say the first word'}</T>
            {unread > 0 ? <View style={s.count}><T style={{ fontSize: 14, lineHeight: 18, fontFamily: Font.strong }}>{unread > 99 ? '99+' : unread}</T></View> : <Ionicons name="chatbubble-outline" size={21} color={Ink.white} />}
          </Pressable>
        )}
      </View>
    </View></OnPhoto>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 36, overflow: 'hidden', backgroundColor: Ink.raised },
  crowd: { position: 'absolute', top: '23%', left: 0, right: 0, alignItems: 'center' },
  top: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minHeight: 40, borderRadius: 24, paddingLeft: 14, paddingRight: 16, paddingVertical: 6, backgroundColor: 'rgba(20,18,25,0.8)' },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 16 },
  say: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, borderRadius: 28, paddingLeft: 8, paddingRight: 18, backgroundColor: Ink.text },
  count: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.accent },
});
