import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import ActiveMoments from '../../components/ActiveMoments';
import FreeCard from '../../components/FreeCard';
import PlanAsk from '../../components/PlanAsk';
import Pull from '../../components/Pull';
import { Button, Cover, T } from '../../components/ui';
import { Font, Ink } from '../../constants/theme';
import { getActiveMoments, getHome, getMyMoments, getYou, Home, PastMoment, Upcoming } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { soon } from '../../lib/ago';
import { setWaiting } from '../../lib/waiting';

// A plan you said yes to, and the one thing it still needs.
function Coming({ plan }: { plan: Upcoming }) {
  const open = plan.phase === 'open', short = plan.needed - plan.going, day = new Date(plan.startsAt);
  const todo = open ? 'The camera is open' : short > 0 ? `${short} more and it's on` : !plan.hasSong ? 'Pick your song' : `${plan.going} going`;
  const go = () => (open ? router.push(`/moment/${plan.id}`)
    : router.push({ pathname: '/circle/[id]/detail', params: { id: plan.circleId, ...(!plan.hasSong && short <= 0 ? { song: plan.id } : {}) } }));
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${plan.title}, ${soon(plan.startsAt)}, ${todo}`} onPress={go} style={({ pressed }) => [s.row, pressed && { opacity: 0.8 }]}>
      <View style={s.date}>
        <T as="small" color={Ink.accent} style={{ fontFamily: Font.strong, fontSize: 13, lineHeight: 16 }}>{day.toLocaleDateString('en-GB', { weekday: 'short' })}</T>
        <T as="heading" style={{ fontSize: 24, lineHeight: 28 }}>{day.getDate()}</T>
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong, fontSize: 17 }}>{plan.title}</T>
        <T as="small" color={Ink.muted} numberOfLines={1}>{soon(plan.startsAt)}, {plan.circleName}</T>
        <T as="small" color={Ink.text} numberOfLines={1}>{todo}</T>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Ink.muted} />
    </Pressable>
  );
}

const Part = ({ name, children }: { name: string; children: React.ReactNode }) => <View style={s.part}><T as="heading">{name}</T>{children}</View>;

// Where friends actually meet: who is free, what is coming up, and what came out of it.
export default function PlansScreen() {
  const { circles, isLoading } = useCircles();
  const [data, setData] = useState<{ home: Home; coming: Upcoming[]; past: PastMoment[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0); // a new number makes the open cameras load again
  const load = useCallback(async () => {
    try {
      const [home, you, past, cameras] = await Promise.all([getHome(), getYou(), getMyMoments(), getActiveMoments()]);
      setData({ home, coming: you.upcoming, past }); setWaiting(home, cameras); setFailed(false);
      return true;
    } catch { setFailed(true); return false; }
  }, []);
  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]));
  const none = !isLoading && circles.length === 0;
  const quiet = data && !data.home.free.length && !data.home.plans.length && !data.coming.length;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top']}>
      <Pull onRefresh={async () => { setTick((n) => n + 1); return load(); }}>
        <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={Ink.text} />}>
          <View style={s.head}><T as="title" accessibilityRole="header">Plans</T></View>
          {none ? (
            <View style={s.empty}>
              <T as="heading" style={{ textAlign: 'center' }}>Plans need people</T>
              <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>Start a circle with your friends, then say when you're free.</T>
              <Button label="Start a circle" onPress={() => router.push('/modal/create-circle')} />
            </View>
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16 }}>
                <Button label="I'm free" icon="hand-left-outline" onPress={() => router.push('/modal/free')} style={{ flex: 1 }} />
                <Button label="Start a plan" kind="quiet" icon="calendar-outline" onPress={() => router.push('/modal/new-plan')} style={{ flex: 1 }} />
              </View>
              <ActiveMoments key={tick} />
              {!data && (failed ? <View style={s.empty}><T as="heading">Could not load your plans</T><Button label="Try again" onPress={load} /></View> : <ActivityIndicator color={Ink.text} style={{ marginTop: 30 }} />)}
              {data && data.home.free.length > 0 && <Part name="Who's free">{data.home.free.map((story) => <FreeCard key={story.id} story={story} onChange={load} />)}</Part>}
              {data && data.home.plans.length > 0 && <Part name="Are you in?">{data.home.plans.map((plan) => <PlanAsk key={plan.id} plan={plan} onChange={load} />)}</Part>}
              {data && data.coming.length > 0 && <Part name="Coming up"><View>{data.coming.map((plan) => <Coming key={plan.id} plan={plan} />)}</View></Part>}
              {quiet && (
                <View style={s.empty}>
                  <T as="heading" style={{ textAlign: 'center' }}>Nothing planned yet</T>
                  <T color={Ink.soft} style={{ textAlign: 'center' }}>Say you're free and see who else is. On the day, everyone going shares one camera.</T>
                </View>
              )}
              {data && data.past.length > 0 && (
                <Part name="Your Moments">
                  <View style={s.grid}>
                    {data.past.map((m) => (
                      <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Watch ${m.title}`} onPress={() => router.push(`/moment/${m.id}`)} style={({ pressed }) => [s.moment, pressed && { opacity: 0.85 }]}>
                        <Cover circle={{ coverUri: m.coverUri }} />
                        <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.88)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
                        <T as="label" numberOfLines={2} style={{ fontFamily: Font.strong }}>{m.title}</T>
                        <T as="small" color={Ink.soft} numberOfLines={1}>{m.circleName}</T>
                      </Pressable>
                    ))}
                  </View>
                </Part>
              )}
            </>
          )}
        </ScrollView>
      </Pull>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { paddingBottom: 120, gap: 26, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { minHeight: 62, justifyContent: 'center', paddingLeft: 18, marginBottom: -20 },
  part: { gap: 12, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#25232B' },
  date: { width: 58, height: 62, borderRadius: 18, backgroundColor: '#211F27', alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  moment: { width: '48.6%', aspectRatio: 0.82, borderRadius: 24, overflow: 'hidden', justifyContent: 'flex-end', padding: 14, backgroundColor: Ink.wash },
  empty: { alignItems: 'center', gap: 8, paddingHorizontal: 34, paddingVertical: 24 },
});
