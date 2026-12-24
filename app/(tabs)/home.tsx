import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Backdrop, Button, Cover, glass, IconButton, T } from '../../components/ui';
import ActiveMoments from '../../components/ActiveMoments';
import FeedCard from '../../components/FeedCard';
import FreeCard from '../../components/FreeCard';
import PendingInvites from '../../components/PendingInvites';
import { Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { FeedItem, getFeed, getHome, Home, OpenPlan, Ring, rsvpPlan } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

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
          <Pressable key={ring.circleId} accessibilityRole="button" accessibilityLabel={`${circle.name} story${ring.unseen ? `, ${ring.unseen} new` : ''}`} onPress={() => router.push(`/story/${ring.circleId}`)} style={s.story}>
            <View style={[s.ring, { borderColor: ring.unseen ? Ink.text : 'rgba(255,255,255,0.25)' }]}><View style={s.disc}><Cover circle={circle} /></View></View>
            <T as="small" color={ring.unseen ? Ink.text : Ink.soft} numberOfLines={1} style={{ textAlign: 'center' }}>{circle.name}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function PlanAsk({ plan, onChange }: { plan: OpenPlan; onChange: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  async function answer(status: 'in' | 'out') {
    setBusy(status);
    try {
      await rsvpPlan(plan.id, status);
      if (status === 'in') router.push({ pathname: '/circle/[id]/detail', params: { id: plan.circleId, song: plan.id } });
      await onChange();
    } catch (e: any) { toast.show(e?.message ?? 'Answer not saved. Try again.', 'error'); }
    finally { setBusy(''); }
  }
  return (
    <View style={[s.ask, glass]}>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/circle/${plan.circleId}/detail`)} style={{ gap: 2 }}>
        <T as="heading">{plan.title}</T>
        <T color={Ink.soft}>{plan.when}{plan.location ? `, ${plan.location}` : ''}</T>
        <T as="small" color={Ink.soft}>{plan.circleName}, {plan.going} in so far</T>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Can't" kind="glass" busy={busy === 'out'} disabled={Boolean(busy)} onPress={() => answer('out')} style={{ flex: 1 }} />
        <Button label="I'm in" busy={busy === 'in'} disabled={Boolean(busy)} onPress={() => answer('in')} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const { user } = useAuth();
  const { circles, refresh } = useCircles();
  const [home, setHome] = useState<Home | null>(null);
  const [more, setMore] = useState<FeedItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = useRef(false), paged = useRef(false);

  const load = useCallback(async () => {
    try {
      const fresh = await getHome();
      setHome(fresh);
      if (!paged.current) setNext(fresh.next); // keep your place once you have scrolled on
      setFailed(false);
    } catch { setFailed(true); }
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
  const again = async () => { paged.current = false; setMore([]); refresh(); await load(); };

  const items = home ? [...home.items, ...more.filter((m) => !home.items.some((i) => i.id === m.id))] : [];
  const quiet = home && !items.length && !home.free.length && !home.plans.length && !home.stories.length;
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={circles[0] ?? { gradientIndex: 0 }} dim={0.44} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <FlatList data={items} keyExtractor={(i) => i.id} onEndReached={older} onEndReachedThreshold={1} showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={false} onRefresh={again} tintColor={Ink.text} />}
          contentContainerStyle={s.page}
          renderItem={({ item }) => <View style={s.item}><FeedCard item={item} me={user?.id} /></View>}
          ListHeaderComponent={
            <View style={{ gap: 18, paddingBottom: 14 }}>
              <View style={s.head}>
                <T as="title" accessibilityRole="header" style={{ flex: 1 }}>Home</T>
                <Pressable accessibilityRole="button" accessibilityLabel="Watch videos" onPress={() => router.push('/watch')} style={[s.watch, glass]}>
                  <Ionicons name="play" size={16} color={Ink.text} /><T as="label" style={{ fontSize: 15 }}>Watch</T>
                </Pressable>
              </View>
              {circles.length > 0 && <Stories rings={home?.stories ?? []} />}
              <PendingInvites onAccepted={again} />
              <ActiveMoments />
              {home && (home.free.length > 0 || home.plans.length > 0) && (
                <View style={{ gap: 14, paddingHorizontal: 14 }}>
                  {home.free.map((story) => <FreeCard key={story.id} story={story} onChange={load} />)}
                  {home.plans.map((plan) => <PlanAsk key={plan.id} plan={plan} onChange={load} />)}
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            failed ? <View style={s.empty}><T as="heading">Could not load Home</T><Button label="Try again" onPress={load} /></View>
              : !home ? <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} />
                : quiet ? (
                  <View style={s.empty}>
                    <T as="heading" style={{ textAlign: 'center' }}>{circles.length ? 'Quiet in here' : 'Start with your people'}</T>
                    <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>
                      {circles.length ? 'Photos, TikToks and songs your circles share will show up here.' : 'Make a circle for friends, family or campus. Everything here comes from them.'}
                    </T>
                    {circles.length ? <Button label="Add to a story" onPress={() => router.push('/modal/new-story')} /> : (
                      <><Button label="New circle" onPress={() => router.push('/modal/create-circle')} /><Button label="Join with an invite" kind="glass" onPress={() => router.push('/modal/join-circle')} /></>
                    )}
                  </View>
                ) : null
          }
          ListFooterComponent={items.length > 0 ? (next ? <ActivityIndicator color={Ink.text} style={{ margin: 24 }} />
            : <View style={{ alignItems: 'center', paddingVertical: 26, gap: 2 }}><T as="heading">You're all caught up</T><T color={Ink.soft}>Go and make something happen.</T></View>) : null} />
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { paddingBottom: 110, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', minHeight: 62, paddingLeft: 22, paddingRight: 16 },
  watch: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 44, paddingHorizontal: 17, borderRadius: 22 },
  story: { width: 78, alignItems: 'center', gap: 5 },
  ring: { width: 78, height: 78, borderRadius: 29, borderWidth: 2.5, padding: 3 },
  disc: { flex: 1, borderRadius: 22, overflow: 'hidden' },
  item: { paddingHorizontal: 14, paddingBottom: 16 },
  ask: { borderRadius: 30, padding: 18, gap: 14 },
  empty: { alignItems: 'center', gap: 8, padding: 30 },
});
