import { MiniPlayer } from '../../components/Songs';
import { shareSong } from '../../lib/pickSong';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Action, ActionMenu, Face, T } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useCircles } from '../../hooks/useCircles';
import { useDirectsInBackground, useDirects } from '../../hooks/useDirects';
import { startPost } from '../../lib/startPhoto';
import { useWaiting } from '../../lib/waiting';
import { Ink } from '../../constants/theme';

const TABS = [
  { name: 'home', label: 'Feed', icon: 'albums' }, { name: 'circles', label: 'Circles', icon: 'people' },
  { name: 'chats', label: 'Chats', icon: 'chatbubble' }, { name: 'profile', label: 'You', icon: 'person' },
] as const;

function TabBar({ state, navigation }: any) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { circles } = useCircles();
  const [adding, setAdding] = useState(false);
  const waiting = useWaiting();
  const { directs } = useDirects();
  const unread = circles.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
  const letters = directs ? directs.chats.reduce((sum, c) => sum + c.unread, 0) + directs.asks.length : 0;
  const news: Record<string, string> = {
    circles: [unread && `${unread} new`, waiting && `${waiting} waiting for you`].filter(Boolean).join(', '),
    chats: letters ? `${letters} new` : '',
  };
  // Only things you share. Starting and finding circles lives in Circles.
  const actions: Action[] = [
    { label: 'New post', icon: 'create-outline', onPress: () => startPost() },
    { label: 'Add to a story', icon: 'aperture-outline', onPress: () => router.push('/modal/new-story') },
    { label: 'Share a song', icon: 'musical-notes-outline', onPress: () => shareSong() },
    { label: "Say you're free", icon: 'hand-left-outline', onPress: () => router.push('/modal/free') },
    { label: 'Start a plan', icon: 'calendar-outline', onPress: () => router.push('/modal/new-plan') },
  ];
  // The rest need a circle, so without one the button goes straight to a post.
  const add = () => (circles.length ? setAdding(true) : startPost());
  const tab = (t: (typeof TABS)[number]) => {
    const index = state.routes.findIndex((r: any) => r.name === t.name), on = state.index === index;
    return (
      <Pressable key={t.name} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${t.label}${news[t.name] ? `, ${news[t.name]}` : ''}`}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: state.routes[index].key, canPreventDefault: true });
          if (!on && !event.defaultPrevented) navigation.navigate(t.name);
        }} style={s.tab}>
        {t.name === 'profile' ? <View style={[s.me, on && { borderColor: Ink.text }]}><Face face={user} size={24} /></View>
          : <Ionicons name={on ? t.icon : (`${t.icon}-outline` as any)} size={24} color={on ? Ink.text : Ink.muted} />}
        <T as="small" color={on ? Ink.text : Ink.muted} style={{ fontSize: 12, lineHeight: 15 }}>{t.label}</T>
        {Boolean(news[t.name]) && <View style={s.dot} />}
      </Pressable>
    );
  };
  // The small player stands beside the bar, not inside it: a phone ignores taps on what sticks out of its box.
  return (
    <>
      <MiniPlayer style={[s.mini, { bottom: 56 + 7 + Math.max(insets.bottom, 8) + 9 }]} />
    <View style={[s.wrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={s.bar} accessibilityRole="tablist">
        {TABS.slice(0, 2).map(tab)}
        <Pressable accessibilityRole="button" accessibilityLabel="Add something" onPress={add} style={({ pressed }) => [s.add, pressed && { opacity: 0.8 }]}>
          <Ionicons name="add" size={30} color={Ink.on} />
        </Pressable>
        {TABS.slice(2).map(tab)}
      </View>
      <ActionMenu title="What's up?" actions={adding ? actions : null} onClose={() => setAdding(false)} />
    </View>
    </>
  );
}

export default function TabsLayout() {
  const { isAuthenticated, isLoading, offline } = useAuth();
  useDirectsInBackground(isAuthenticated);
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace(offline ? '/' : '/login');
  }, [isAuthenticated, isLoading, offline]);
  return (
    <Tabs initialRouteName="home" tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: Ink.white } }}>
      {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />)}
    </Tabs>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingTop: 7, backgroundColor: Ink.bar, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Ink.pressed },
  // Its place is counted in points, not '100%': phones leave the gesture bar out of that sum and it landed on the plus button.
  mini: { position: 'absolute', left: 10, right: 10, maxWidth: 460, marginHorizontal: 'auto', elevation: 6, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  bar: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 480, height: 56, paddingHorizontal: 8 },
  tab: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 3 },
  add: { width: 50, height: 50, borderRadius: 25, backgroundColor: Ink.accent, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 },
  me: { borderRadius: 15, borderWidth: 2, borderColor: 'transparent', margin: -2 },
  dot: { position: 'absolute', top: 5, right: '28%', width: 9, height: 9, borderRadius: 5, backgroundColor: Ink.dot },
});
