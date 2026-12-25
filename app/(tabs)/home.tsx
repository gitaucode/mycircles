import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Cover, Face, T } from '../../components/ui';
import FeedCard from '../../components/FeedCard';
import Pull from '../../components/Pull';
import { Font, Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { ActiveMoment, FeedItem, getActiveMoments, getAsks, getFeed, getHome, getInvites, getPublic, Home, PublicPost, Ring } from '../../data/api';
import { setFeedSide, Side } from '../../lib/feedSide';
import { useCircles } from '../../hooks/useCircles';

// Stories belong to a circle, so the ring goes round the circle and not one person.
function Stories({ rings }: { rings: Ring[] }) {
  const { circles } = useCircles();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Add to a story" onPress={() => router.push('/modal/new-story')} style={s.story}>
        <View style={[s.ring, { borderColor: 'transparent' }]}><View style={[s.disc, { backgroundColor: SOLID, alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="add" size={28} color={Ink.text} /></View></View>
        <T as="small" numberOfLines={1}>Add</T>
      </Pressable>
      {rings.map((ring) => {
        const circle = circles.find((c) => c.id === ring.circleId);
        if (!circle) return null;
        return (
          <Pressable key={ring.circleId} accessibilityRole="button" accessibilityLabel={`${circle.name} story${ring.unseen ? `, ${ring.unseen} new` : ''}, last from ${ring.last.name}`} onPress={() => router.push(`/story/${ring.circleId}`)} style={s.story}>
            <View style={[s.ring, { borderColor: ring.unseen ? Ink.accent : '#3A3742' }]}><View style={s.disc}><Cover circle={circle} /></View>
              <View style={s.who}><Face face={ring.last.face} size={30} edge={Ink.white} /></View>
            </View>
            <T as="small" color={ring.unseen ? Ink.text : Ink.muted} numberOfLines={1} style={{ textAlign: 'center', fontSize: 13 }}>{circle.name}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// Everything that wants an answer waits behind the bell, on its own page.
function Bell({ count }: { count: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={count ? `Happening, ${count} waiting for you` : 'Happening'} onPress={() => router.push('/happening')} style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}>
      <Ionicons name="notifications-outline" size={21} color={Ink.text} />
      {count > 0 && <View style={s.count}><T style={{ fontSize: 11, lineHeight: 14, fontFamily: Font.strong }}>{count > 9 ? '9+' : count}</T></View>}
    </Pressable>
  );
}

const SIDES: { id: Side; label: string }[] = [{ id: 'circles', label: 'Your circles' }, { id: 'everyone', label: 'Everyone' }];

export default function FeedScreen() {
  const { user } = useAuth();
  const { circles, isLoading, refresh } = useCircles();
  const sent = useLocalSearchParams<{ side?: Side; at?: string }>();
  const [picked, setPicked] = useState<Side | null>(null);
  useEffect(() => { if (sent.side) setPicked(sent.side); }, [sent.side, sent.at]);
  // With no circles yet, the open side is the one with something on it.
  const side: Side = picked ?? (!isLoading && !circles.length ? 'everyone' : 'circles'), open = side === 'everyone';
  const [openPage, setOpen] = useState<{ items: PublicPost[]; next: string | null } | null>(null);
  const [home, setHome] = useState<Home | null>(null);
  const [more, setMore] = useState<FeedItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [cameras, setCameras] = useState<ActiveMoment[]>([]);
  const [invites, setInvites] = useState(0);
  const loading = useRef(false), paged = useRef(false), openPaged = useRef(false);
  const [asks, setAsks] = useState(0);

  const loadOpen = useCallback(async () => {
    try {
      const fresh = await getPublic();
      // New ones go on top, and whatever you already scrolled to stays put.
      setOpen((was) => (was && openPaged.current ? { items: [...fresh.items, ...was.items.filter((p) => !fresh.items.some((f) => f.id === p.id))], next: was.next } : fresh));
      setFailed(false);
      return true;
    } catch { setFailed(true); return false; }
  }, []);
  const load = useCallback(async () => {
    getActiveMoments().then(setCameras).catch(() => {});
    getInvites().then((list) => setInvites(list.length)).catch(() => {});
    getAsks().then((list) => setAsks(list.length)).catch(() => {});
    try {
      const fresh = await getHome();
      setHome(fresh);
      if (!paged.current) setNext(fresh.next); // keep your place once you have scrolled on
      setFailed(false);
      return true;
    } catch { setFailed(true); return false; }
  }, []);
  useFocusEffect(useCallback(() => {
    setFeedSide(side);
    const both = () => { load(); if (open) loadOpen(); };
    both();
    const timer = setInterval(both, 30000);
    return () => clearInterval(timer);
  }, [load, loadOpen, open, side]));
  async function older() {
    if (open) {
      if (!openPage?.next || loading.current) return;
      loading.current = true; openPaged.current = true;
      try { const page = await getPublic(openPage.next); setOpen((was) => ({ items: [...(was?.items ?? []), ...page.items.filter((p) => !was?.items.some((o) => o.id === p.id))], next: page.next })); }
      catch { /* scrolling again retries */ } finally { loading.current = false; }
      return;
    }
    if (!next || loading.current) return;
    loading.current = true; paged.current = true;
    try { const page = await getFeed(next); setMore((prev) => [...prev, ...page.items]); setNext(page.next); }
    catch { /* scrolling again retries */ } finally { loading.current = false; }
  }
  const again = async () => {
    if (open) { openPaged.current = false; load(); return loadOpen(); }
    refresh(); const fine = await load(); if (fine) { paged.current = false; setMore([]); await load(); } return fine;
  };

  const items: FeedItem[] = open ? openPage?.items ?? [] : home ? [...home.items, ...more.filter((m) => !home.items.some((i) => i.id === m.id))] : [];
  const waiting = home ? cameras.filter((c) => c.phase === 'open').length + home.free.filter((f) => !f.mine && !f.free!.going).length + home.plans.length + invites + asks : 0;
  const ready = open ? openPage : home, hasMore = open ? openPage?.next : next, quiet = ready && !items.length;
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <Pull onRefresh={again}>
        <FlatList data={items} keyExtractor={(i) => i.id} onEndReached={older} onEndReachedThreshold={1} showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={false} onRefresh={again} tintColor={Ink.text} />}
          contentContainerStyle={s.page}
          renderItem={({ item }) => <FeedCard item={item} me={user?.id} onGone={again} />}
          ListHeaderComponent={
            <View style={{ paddingBottom: open ? 0 : 16 }}>
              <View style={s.head}>
                <T as="title" accessibilityRole="header" style={{ flex: 1 }}>Feed</T>
                <Pressable accessibilityRole="button" accessibilityLabel="Find people and circles" onPress={() => router.push('/discover')} style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}>
                  <Ionicons name="search" size={19} color={Ink.text} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Watch videos" onPress={() => router.push('/watch')} style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}>
                  <Ionicons name="play" size={18} color={Ink.text} style={{ marginLeft: 2 }} />
                </Pressable>
                <Bell count={waiting} />
              </View>
              <View style={s.sides} accessibilityRole="tablist">
                {SIDES.map(({ id, label }) => (
                  <Pressable key={id} accessibilityRole="tab" accessibilityLabel={label} aria-selected={side === id} onPress={() => { setFailed(false); setPicked(id); }} style={[s.side, side === id && { borderBottomColor: Ink.accent }]}>
                    <T as="label" color={side === id ? Ink.text : Ink.muted}>{label}</T>
                  </Pressable>
                ))}
              </View>
              {!open && circles.length > 0 && <View style={{ paddingTop: 10 }}><Stories rings={home?.stories ?? []} /></View>}
            </View>
          }
          ListEmptyComponent={
            failed && !ready ? <View style={s.empty}><T as="heading">Could not load your feed</T><Button label="Try again" onPress={again} /></View>
              : !ready ? <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} />
                : quiet && open ? (
                  <View style={s.empty}>
                    <T as="heading" style={{ textAlign: 'center' }}>Nobody has posted here yet</T>
                    <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>Posts here are seen by everyone on My Circles.</T>
                    <Button label="Post something" onPress={() => router.push('/modal/new-post')} />
                  </View>
                ) : quiet ? (
                  <View style={s.empty}>
                    <T as="heading" style={{ textAlign: 'center' }}>{circles.length ? 'Quiet in here' : 'Start with your people'}</T>
                    <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>
                      {circles.length ? 'Photos, videos, songs and posts from your circles show up here.' : 'Make a circle for friends, family or campus. Everything here comes from them.'}
                    </T>
                    {circles.length ? <Button label="Post something" onPress={() => router.push('/modal/new-post')} /> : (
                      <><Button label="New circle" onPress={() => router.push('/modal/create-circle')} /><Button label="Join with an invite" kind="glass" onPress={() => router.push('/modal/join-circle')} /></>
                    )}
                  </View>
                ) : null
          }
          ListFooterComponent={items.length > 0 ? (hasMore ? <ActivityIndicator color={Ink.text} style={{ margin: 24 }} />
            : <View style={{ alignItems: 'center', paddingVertical: 26, gap: 2 }}><T as="heading">You're all caught up</T><T color={Ink.soft}>Go and make something happen.</T></View>) : null} />
        </Pull>
      </SafeAreaView>
    </View>
  );
}

const SOLID = '#211F27';
const s = StyleSheet.create({
  page: { paddingBottom: 110, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 62, paddingLeft: 18, paddingRight: 16 },
  sides: { flexDirection: 'row' },
  side: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: '#25232B' },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: SOLID, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -3, right: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: Ink.accent, borderWidth: 2, borderColor: Ink.white, alignItems: 'center', justifyContent: 'center' },
  story: { width: 78, alignItems: 'center', gap: 5 },
  ring: { width: 78, height: 78, borderRadius: 39, borderWidth: 2.5, padding: 3 },
  who: { position: 'absolute', right: -5, bottom: -4 },
  disc: { flex: 1, borderRadius: 35, overflow: 'hidden' },
  empty: { alignItems: 'center', gap: 8, padding: 30 },
});
