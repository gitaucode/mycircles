import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Cover, Face, IconButton, T } from '../../components/ui';
import FeedCard from '../../components/FeedCard';
import { SongRow } from '../../components/LinkCard';
import Pull from '../../components/Pull';
import { Font, Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { FeedItem, getMyMoments, getMyPosts, getYou, PastMoment, Upcoming, You } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { soon } from '../../lib/ago';

const TABS = ['Posts', 'Moments', 'Songs'] as const;
type Row = { key: string; post?: FeedItem; moments?: PastMoment[]; song?: You['songs'][number] };

// Your next plans, and the one thing each still needs from you.
function Next({ plan }: { plan: Upcoming }) {
  const open = plan.phase === 'open', short = plan.needed - plan.going;
  const todo = open ? 'Add your photos' : short > 0 ? `${short} more and it's on` : !plan.hasSong ? 'Pick your song' : `${plan.going} going`;
  const go = () => (open ? router.push(`/moment/${plan.id}`)
    : router.push({ pathname: '/circle/[id]/detail', params: { id: plan.circleId, ...(!plan.hasSong && short <= 0 ? { song: plan.id } : {}) } }));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${plan.title}, ${soon(plan.startsAt)}, ${todo}`} onPress={go} style={({ pressed }) => [s.next, pressed && { opacity: 0.8 }]}>
      <T as="small" color={Ink.muted} numberOfLines={1}>{soon(plan.startsAt)}</T>
      <T as="heading" numberOfLines={2} style={{ flex: 1 }}>{plan.title}</T>
      <T as="small" color={Ink.muted} numberOfLines={1}>{plan.circleName}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name={open ? 'camera' : short > 0 ? 'people' : !plan.hasSong ? 'musical-notes' : 'checkmark-circle'} size={16} color={Ink.accent} />
        <T as="label" numberOfLines={1} style={{ fontSize: 14, flex: 1 }}>{todo}</T>
      </View>
    </Pressable>
  );
}

export default function YouScreen() {
  const { user } = useAuth();
  const { circles, refresh } = useCircles();
  const [you, setYou] = useState<You | null>(null);
  const [moments, setMoments] = useState<PastMoment[]>([]);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Posts');
  const [more, setMore] = useState<FeedItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const loading = useRef(false), paged = useRef(false);

  const load = useCallback(async () => {
    try {
      const [mine, past] = await Promise.all([getYou(), getMyMoments()]);
      setYou(mine); setMoments(past); setFailed(false);
      if (!paged.current) setNext(mine.posts.next);
      return true;
    } catch { setFailed(true); return false; }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const again = async () => { refresh(); paged.current = false; setMore([]); return load(); };
  async function older() {
    if (tab !== 'Posts' || !next || loading.current) return;
    loading.current = true; paged.current = true;
    try { const page = await getMyPosts(next); setMore((prev) => [...prev, ...page.items]); setNext(page.next); }
    catch { /* scrolling again retries */ } finally { loading.current = false; }
  }

  const posts = you ? [...you.posts.items, ...more.filter((m) => !you.posts.items.some((i) => i.id === m.id))] : [];
  const rows: Row[] = tab === 'Posts' ? posts.map((post) => ({ key: post.id, post }))
    : tab === 'Songs' ? (you?.songs ?? []).map((song) => ({ key: song.url, song }))
      : Array.from({ length: Math.ceil(moments.length / 2) }, (_, i) => ({ key: `m${i}`, moments: moments.slice(i * 2, i * 2 + 2) }));
  const empty = {
    Posts: { text: 'Photos, videos, songs and words you share with your circles show up here.', label: 'Post something', go: () => router.push('/modal/new-post') },
    Moments: { text: 'Go to a plan with your people. The photos everyone took stay here afterwards.', label: 'Start a plan', go: () => router.push('/modal/new-plan') },
    Songs: { text: 'Songs you share in a chat or pick for a plan land here.', label: 'See the playlists', go: () => router.push('/(tabs)/music') },
  }[tab];
  const counts = you ? [[you.counts.circles, you.counts.circles === 1 ? 'circle' : 'circles'], [you.counts.plans, you.counts.plans === 1 ? 'plan joined' : 'plans joined'], [you.counts.photos, you.counts.photos === 1 ? 'photo shared' : 'photos shared']] as const : [];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top']}>
      <Pull onRefresh={again}>
        <FlatList data={rows} keyExtractor={(r) => r.key} onEndReached={older} onEndReachedThreshold={1} showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={false} onRefresh={again} tintColor={Ink.text} />} contentContainerStyle={s.page}
          renderItem={({ item }) => item.post ? <FeedCard item={item.post} me={user?.id} onGone={again} />
            : item.song ? <View style={s.song}><SongRow link={item.song} note={item.song.plan ? `For ${item.song.plan}` : item.song.by ?? 'Shared in a chat'} /></View>
              : (
                <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 10 }}>
                  {item.moments!.map((m) => (
                    <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Watch ${m.title}`} onPress={() => router.push(`/moment/${m.id}`)} style={({ pressed }) => [s.moment, pressed && { opacity: 0.85 }]}>
                      <Cover circle={{ coverUri: m.coverUri }} />
                      <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.88)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
                      <T as="label" numberOfLines={2} style={{ fontFamily: Font.strong }}>{m.title}</T>
                      <T as="small" color={Ink.soft} numberOfLines={1}>{m.circleName}</T>
                    </Pressable>
                  ))}
                  {item.moments!.length === 1 && <View style={{ flex: 1 }} />}
                </View>
              )}
          ListHeaderComponent={
            <View style={{ gap: 22, paddingBottom: tab === 'Posts' ? 0 : 16 }}>
              <View>
                <View style={s.bar}>
                  <T as="label" color={Ink.muted} style={{ flex: 1 }}>{user?.username}</T>
                  <IconButton icon="globe-outline" label="What everyone sees" size={23} onPress={() => router.push(`/person/${user?.username.replace('@', '')}`)} />
                  <IconButton icon="settings-outline" label="Settings" size={23} onPress={() => router.push('/settings')} />
                </View>
                <View style={s.top}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Change your photo" onPress={() => router.push('/modal/edit-avatar')}>
                    <Face face={user} size={92} />
                    <View style={s.pencil}><Ionicons name="camera" size={14} color={Ink.text} /></View>
                  </Pressable>
                  <View style={{ flex: 1, gap: 3 }}>
                    <T as="title" numberOfLines={2} style={{ fontSize: 26, lineHeight: 30 }}>{user?.name}</T>
                    {user?.bio?.trim() ? <T color={Ink.soft}>{user.bio}</T> : (
                      <Pressable accessibilityRole="button" onPress={() => router.push('/modal/edit-profile')} style={{ minHeight: 32, justifyContent: 'center' }}><T color={Ink.muted}>Add a few words about you</T></Pressable>
                    )}
                  </View>
                </View>
              </View>
              {counts.length > 0 && (
                <View style={s.counts}>
                  {counts.map(([n, label]) => <View key={label} style={{ flex: 1 }}><T as="heading" style={{ fontSize: 22, lineHeight: 26 }}>{n}</T><T as="small" color={Ink.muted}>{label}</T></View>)}
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16 }}>
                <Button label="I'm free" icon="hand-left-outline" onPress={() => router.push('/modal/free')} style={{ flex: 1, minHeight: 46 }} />
                <Button label="Edit profile" kind="quiet" onPress={() => router.push('/modal/edit-profile')} style={{ flex: 1, minHeight: 46 }} />
              </View>
              {you && you.upcoming.length > 0 && (
                <View style={{ gap: 11 }}>
                  <T as="heading" style={{ paddingHorizontal: 16 }}>Coming up</T>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
                    {you.upcoming.map((plan) => <Next key={plan.id} plan={plan} />)}
                  </ScrollView>
                </View>
              )}
              {circles.length > 0 && (
                <View style={{ gap: 11 }}>
                  <T as="heading" style={{ paddingHorizontal: 16 }}>Your circles</T>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16 }}>
                    {circles.map((circle) => (
                      <Pressable key={circle.id} accessibilityRole="button" accessibilityLabel={circle.name} onPress={() => router.push(`/circle/${circle.id}/detail`)} style={{ width: 70, alignItems: 'center', gap: 6 }}>
                        <View style={s.circle}><Cover circle={circle} /></View>
                        <T as="small" color={Ink.muted} numberOfLines={1} style={{ fontSize: 13 }}>{circle.name}</T>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}
              <View style={s.tabs} accessibilityRole="tablist">
                {TABS.map((name) => (
                  <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === name }} accessibilityLabel={`Your ${name.toLowerCase()}`} onPress={() => setTab(name)} style={[s.tab, tab === name && { borderBottomColor: Ink.accent }]}>
                    <T as="label" color={tab === name ? Ink.text : Ink.muted}>{name}</T>
                  </Pressable>
                ))}
              </View>
            </View>
          }
          ListEmptyComponent={!you && !failed ? <ActivityIndicator color={Ink.text} style={{ marginTop: 40 }} /> : (
            <View style={s.empty}>
              <T color={Ink.muted} style={{ textAlign: 'center' }}>{failed && !you ? 'Could not load your page.' : empty.text}</T>
              <Button label={failed && !you ? 'Try again' : empty.label} kind="quiet" onPress={failed && !you ? load : empty.go} />
            </View>
          )}
          ListFooterComponent={tab === 'Posts' && next && posts.length > 0 ? <ActivityIndicator color={Ink.text} style={{ margin: 24 }} /> : null} />
      </Pull>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { paddingBottom: 110, width: '100%', maxWidth: 560, alignSelf: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingLeft: 18, paddingRight: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  pencil: { position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15, backgroundColor: Ink.accent, borderWidth: 3, borderColor: Ink.white, alignItems: 'center', justifyContent: 'center' },
  counts: { flexDirection: 'row', gap: 10, paddingHorizontal: 18 },
  next: { width: 176, height: 148, borderRadius: 24, padding: 15, gap: 5, backgroundColor: '#1B1920' },
  circle: { width: 66, height: 66, borderRadius: 33, overflow: 'hidden' },
  tabs: { flexDirection: 'row', paddingHorizontal: 8 },
  tab: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: '#25232B' },
  song: { paddingHorizontal: 16, paddingBottom: 14 },
  moment: { flex: 1, aspectRatio: 0.82, borderRadius: 24, overflow: 'hidden', justifyContent: 'flex-end', padding: 14, backgroundColor: Ink.wash },
  empty: { alignItems: 'center', gap: 14, paddingHorizontal: 40, paddingTop: 26 },
});
