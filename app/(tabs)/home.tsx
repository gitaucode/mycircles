import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Backdrop, Button, Cover, Face, glass, T } from '../../components/ui';
import FeedCard from '../../components/FeedCard';
import Pull from '../../components/Pull';
import { Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { ActiveMoment, FeedItem, getActiveMoments, getFeed, getHome, getInvites, Home, Ring } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';

// Stories belong to a circle, so the ring goes round the circle and not one person.
function Stories({ rings }: { rings: Ring[] }) {
  const { circles } = useCircles();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Add to a story" onPress={() => router.push('/modal/new-story')} style={s.story}>
        <View style={[s.ring, { borderColor: 'transparent' }]}><View style={[s.disc, glass, { alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="add" size={28} color={Ink.text} /></View></View>
        <T as="small" numberOfLines={1}>Add</T>
      </Pressable>
      {rings.map((ring) => {
        const circle = circles.find((c) => c.id === ring.circleId);
        if (!circle) return null;
        return (
          <Pressable key={ring.circleId} accessibilityRole="button" accessibilityLabel={`${circle.name} story${ring.unseen ? `, ${ring.unseen} new` : ''}, last from ${ring.last.name}`} onPress={() => router.push(`/story/${ring.circleId}`)} style={s.story}>
            <View style={[s.ring, { borderColor: ring.unseen ? Ink.text : 'rgba(255,255,255,0.25)' }]}><View style={s.disc}><Cover circle={circle} /></View>
              <View style={s.who}><Face face={ring.last.face} size={30} edge={Ink.white} /></View>
            </View>
            <T as="small" color={ring.unseen ? Ink.text : Ink.soft} numberOfLines={1} style={{ textAlign: 'center' }}>{circle.name}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// The one line about things that want an answer. Everything behind it lives on its own page.
function Happening({ home, cameras, invites }: { home: Home; cameras: ActiveMoment[]; invites: number }) {
  const open = cameras.filter((c) => c.phase === 'open');
  const free = home.free.filter((f) => !f.mine && !f.free!.going);
  const count = open.length + free.length + home.plans.length + invites;
  if (!count) return null;
  const words = open[0] ? `${open[0].title}: camera is open`
    : free[0] ? `${free[0].from.name.split(' ')[0]} is free${free[0].text ? `: ${free[0].text}` : ''}`
      : home.plans[0] ? `Are you in for ${home.plans[0].title}?` : 'Someone invited you to a circle';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Happening: ${words}${count > 1 ? `, and ${count - 1} more` : ''}`} onPress={() => router.push('/happening')} style={({ pressed }) => [s.now, glass, pressed && { opacity: 0.8 }]}>
      <View style={s.live} />
      <T as="label" numberOfLines={1} style={{ flex: 1, fontSize: 15 }}>{words}</T>
      {count > 1 && <T as="small" color={Ink.soft}>{count - 1} more</T>}
      <Ionicons name="chevron-forward" size={16} color={Ink.soft} />
    </Pressable>
  );
}

export default function FeedScreen() {
  const { user } = useAuth();
  const { circles, refresh } = useCircles();
  const [home, setHome] = useState<Home | null>(null);
  const [more, setMore] = useState<FeedItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [cameras, setCameras] = useState<ActiveMoment[]>([]);
  const [invites, setInvites] = useState(0);
  const loading = useRef(false), paged = useRef(false);

  const load = useCallback(async () => {
    getActiveMoments().then(setCameras).catch(() => {});
    getInvites().then((list) => setInvites(list.length)).catch(() => {});
    try {
      const fresh = await getHome();
      setHome(fresh);
      if (!paged.current) setNext(fresh.next); // keep your place once you have scrolled on
      setFailed(false);
      return true;
    } catch { setFailed(true); return false; }
  }, []);
  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]));
  async function older() {
    if (!next || loading.current) return;
    loading.current = true; paged.current = true;
    try { const page = await getFeed(next); setMore((prev) => [...prev, ...page.items]); setNext(page.next); }
    catch { /* scrolling again retries */ } finally { loading.current = false; }
  }
  const again = async () => { refresh(); const fine = await load(); if (fine) { paged.current = false; setMore([]); await load(); } return fine; };

  const items = home ? [...home.items, ...more.filter((m) => !home.items.some((i) => i.id === m.id))] : [];
  const quiet = home && !items.length;
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={circles[0] ?? { gradientIndex: 0 }} dim={0.44} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <Pull onRefresh={again}>
        <FlatList data={items} keyExtractor={(i) => i.id} onEndReached={older} onEndReachedThreshold={1} showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={false} onRefresh={again} tintColor={Ink.text} />}
          contentContainerStyle={s.page}
          renderItem={({ item }) => <View style={s.item}><FeedCard item={item} me={user?.id} /></View>}
          ListHeaderComponent={
            <View style={{ gap: 18, paddingBottom: 14 }}>
              <View style={s.head}>
                <T as="title" accessibilityRole="header" style={{ flex: 1 }}>Feed</T>
                <Pressable accessibilityRole="button" accessibilityLabel="Watch videos" onPress={() => router.push('/watch')} style={[s.watch, glass]}>
                  <Ionicons name="play" size={16} color={Ink.text} /><T as="label" style={{ fontSize: 15 }}>Watch</T>
                </Pressable>
              </View>
              {circles.length > 0 && <Stories rings={home?.stories ?? []} />}
              {home && <Happening home={home} cameras={cameras} invites={invites} />}
            </View>
          }
          ListEmptyComponent={
            failed ? <View style={s.empty}><T as="heading">Could not load your feed</T><Button label="Try again" onPress={load} /></View>
              : !home ? <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} />
                : quiet ? (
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
          ListFooterComponent={items.length > 0 ? (next ? <ActivityIndicator color={Ink.text} style={{ margin: 24 }} />
            : <View style={{ alignItems: 'center', paddingVertical: 26, gap: 2 }}><T as="heading">You're all caught up</T><T color={Ink.soft}>Go and make something happen.</T></View>) : null} />
        </Pull>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { paddingBottom: 110, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 62, paddingLeft: 22, paddingRight: 16 },
  watch: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 44, paddingHorizontal: 17, borderRadius: 22 },
  story: { width: 78, alignItems: 'center', gap: 5 },
  ring: { width: 78, height: 78, borderRadius: 39, borderWidth: 2.5, padding: 3 },
  who: { position: 'absolute', right: -5, bottom: -4 },
  disc: { flex: 1, borderRadius: 35, overflow: 'hidden' },
  item: { paddingHorizontal: 14, paddingBottom: 16 },
  now: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, marginHorizontal: 14, paddingHorizontal: 16, borderRadius: 23 },
  live: { width: 8, height: 8, borderRadius: 4, backgroundColor: Ink.dot },
  empty: { alignItems: 'center', gap: 8, padding: 30 },
});
