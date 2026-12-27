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
type News = { id: string; icon: keyof typeof Ionicons.glyphMap; text: string; hot?: boolean; open: () => void; button?: { label: string; press: () => Promise<unknown> } };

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
      id: f.id, icon: 'hand-left', text: `${f.mine ? 'You are' : `${f.from.name.split(' ')[0]} is`} free${f.text ? `: ${f.text}` : ''}, ${day(f.free!.startsAt)}`, open: () => page(),
      button: f.mine || f.free!.going ? undefined : { label: 'Me too', press: async () => { const { planId } = await joinFree(f.id, circle.id, true); if (planId && !f.free!.planId) toast("It's on! You have a plan."); } },
    })),
    ...here(now.home.plans).map((p): News => ({ id: p.id, icon: 'calendar', text: `${p.title}, ${p.when}`, open: () => page(), button: { label: "I'm in", press: async () => { await rsvpPlan(p.id, 'in'); page(p.id); } } })),
    ...cameras.filter((c) => c.phase !== 'open').map(camera),
    ...coming.filter((p) => !cameras.some((c) => c.id === p.id)).map((p): News => ({ id: p.id, icon: 'calendar', text: `${p.title}, ${day(p.startsAt)}`, open: () => page() })),
  ];
}

// One circle, filling the screen. The photo opens the circle; what people said opens the chat.
export default function CircleCard({ circle, news, width, height, onChange }: { circle: Circle; news: News[]; width: number; height: number; onChange: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const unread = circle.unreadCount ?? 0, talk = (circle.talk ?? []).slice(height < 440 ? -1 : -2), alone = circle.memberCount === 1;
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
        {!circle.coverUri && <View pointerEvents="none" style={s.crowd}><Cluster faces={circle.faces} size={Math.min(190, height * 0.32)} edge="rgba(255,255,255,0.9)" /></View>}
        <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0.18)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0.55)', 'rgba(10,8,14,0.93)']} locations={[0, 0.3, 0.62, 1]} style={StyleSheet.absoluteFill} />
      </Pressable>
      {(first || !circle.coverUri) && (
        <View style={s.top} pointerEvents="box-none">
          {first && <View style={{ flexDirection: 'row', gap: 8 }} pointerEvents="box-none">
            <Pressable accessibilityRole="button" accessibilityLabel={first.text} onPress={first.open} style={({ pressed }) => [s.pill, first.hot && { backgroundColor: Ink.accent }, pressed && { opacity: 0.8 }]}>
              <Ionicons name={first.icon} size={17} color={Ink.text} />
              <T as="label" numberOfLines={2} style={{ flexShrink: 1, fontSize: 15, lineHeight: 19 }}>{first.text}</T>
            </Pressable>
            {first.button && <Button label={first.button.label} busy={busy} onPress={() => press(first.button!.press)} style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 15 }} />}
          </View>}
          {news.length > 1 && <Pressable accessibilityRole="button" onPress={() => router.push(`/circle/${circle.id}/detail`)} style={[s.pill, s.more]}><T as="small">{news.length - 1} more happening</T></Pressable>}
          {!circle.coverUri && (
            <Pressable accessibilityRole="button" accessibilityLabel="Add a cover photo" onPress={() => router.push({ pathname: '/modal/cover', params: { id: circle.id } })} style={({ pressed }) => [s.pill, { alignSelf: 'flex-start' }, pressed && { opacity: 0.8 }]}>
              <Ionicons name="image" size={17} color={Ink.text} /><T as="label" style={{ fontSize: 15, lineHeight: 19 }}>Add a cover photo</T>
            </Pressable>
          )}
        </View>
      )}
      <View style={s.bottom} pointerEvents="box-none">
        <View pointerEvents="none">
          <T as="title" numberOfLines={2} style={{ fontSize: 40, lineHeight: 43, letterSpacing: -1.2 }}>{circle.name}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 7 }}>
            <View style={{ flexDirection: 'row' }}>{(circle.faces ?? []).slice(0, 4).map((face, i) => <View key={i} style={{ marginLeft: i ? -9 : 0 }}><Face face={face} size={32} edge="#FFFFFF" /></View>)}</View>
            <T>{alone ? 'Just you so far' : `${circle.memberCount} people`}</T>
          </View>
        </View>
        {talk.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel={talk.map((m) => `${m.mine ? 'You' : m.name}: ${m.text}`).join('. ')} onPress={chat} style={{ gap: 8 }}>
            {talk.map((m) => (
              <View key={m.id} style={s.line}>
                <Face face={m.face} size={32} />
                <View style={s.bubble}><T numberOfLines={2}>{plainLinks(m.text)}</T></View>
              </View>
            ))}
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={alone ? `Invite people to ${circle.name}` : `${circle.name} chat${unread ? `, ${unread} new` : ''}`}
          onPress={() => (alone ? router.push({ pathname: '/circle/[id]/detail', params: { id: circle.id, tab: 'People' } }) : chat())} style={({ pressed }) => [s.go, pressed && { opacity: 0.85 }]}>
          <T as="label" color={Ink.white} style={{ fontFamily: Font.strong, fontSize: 17 }}>{alone ? 'Invite people' : talk.length ? 'Open chat' : 'Say the first word'}</T>
          {unread > 0 && <View style={s.count}><T style={{ fontSize: 14, lineHeight: 18, fontFamily: Font.strong }}>{unread > 99 ? '99+' : unread}</T></View>}
        </Pressable>
      </View>
    </View></OnPhoto>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 36, overflow: 'hidden', backgroundColor: Ink.raised },
  crowd: { position: 'absolute', top: '20%', left: 0, right: 0, alignItems: 'center' },
  top: { position: 'absolute', top: 14, left: 14, right: 14, gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minHeight: 40, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 5, backgroundColor: 'rgba(20,18,25,0.8)' },
  more: { minHeight: 34, borderRadius: 17, alignSelf: 'flex-start' },
  bottom: { position: 'absolute', left: 16, right: 16, bottom: 16, gap: 13 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubble: { flexShrink: 1, borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: 'rgba(40,36,48,0.92)' },
  go: { height: 52, borderRadius: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: Ink.text },
  count: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.accent },
});
