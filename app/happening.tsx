import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import ActiveMoments from '../components/ActiveMoments';
import FreeCard from '../components/FreeCard';
import PendingInvites from '../components/PendingInvites';
import PlanAsk from '../components/PlanAsk';
import { Backdrop, Button, goBack, IconButton, T } from '../components/ui';
import { Ink } from '../constants/theme';
import { getHome, Home } from '../data/api';
import { useCircles } from '../hooks/useCircles';

// Everything that wants something from you: cameras, who is free, plans to answer, invites.
export default function HappeningScreen() {
  const insets = useSafeAreaInsets();
  const { circles, refresh } = useCircles();
  const [home, setHome] = useState<Home | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try { setHome(await getHome()); setFailed(false); } catch { setFailed(true); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={circles[0] ?? { gradientIndex: 0 }} dim={0.46} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40, gap: 26, width: '100%', maxWidth: 560, alignSelf: 'center' }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={Ink.text} />}>
        <View style={s.head}><IconButton icon="chevron-back" label="Back" back={Ink.glass} size={22} onPress={goBack} /><T as="title" accessibilityRole="header">Happening</T></View>
        <PendingInvites onAccepted={() => { refresh(); load(); }} />
        <ActiveMoments />
        {!home && (failed ? <View style={{ padding: 20 }}><Button label="Could not load. Try again" kind="glass" onPress={load} /></View> : <ActivityIndicator color={Ink.text} />)}
        {home && home.free.length > 0 && (
          <View style={s.part}><T as="heading" style={s.name}>Who's free</T>{home.free.map((story) => <FreeCard key={story.id} story={story} onChange={load} />)}</View>
        )}
        {home && home.plans.length > 0 && (
          <View style={s.part}><T as="heading" style={s.name}>Are you in?</T>{home.plans.map((plan) => <PlanAsk key={plan.id} plan={plan} onChange={load} />)}</View>
        )}
        {home && !home.free.length && !home.plans.length && (
          <View style={{ alignItems: 'center', gap: 10, paddingHorizontal: 30 }}>
            <T color={Ink.soft} style={{ textAlign: 'center' }}>No plans waiting for you.</T>
            <Button label="Say you're free" kind="glass" onPress={() => router.push('/modal/free')} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 },
  part: { gap: 12, paddingHorizontal: 14 },
  name: { paddingLeft: 6 },
});
