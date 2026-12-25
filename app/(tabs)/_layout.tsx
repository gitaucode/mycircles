import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Action, ActionMenu, Face, T } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { useCircles } from '../../hooks/useCircles';
import { Ink } from '../../constants/theme';

const TABS = [
  { name: 'home', label: 'Feed', icon: 'albums' }, { name: 'circles', label: 'Chats', icon: 'chatbubble' },
  { name: 'music', label: 'Music', icon: 'musical-notes' }, { name: 'profile', label: 'You', icon: 'person' },
] as const;

function TabBar({ state, navigation }: any) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { circles } = useCircles();
  const [adding, setAdding] = useState(false);
  const unread = circles.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
  const actions: Action[] = circles.length === 0 ? [
    { label: 'Post for everyone', icon: 'create-outline', onPress: () => router.push('/modal/new-post') },
    { label: 'Start a circle', icon: 'people-outline', onPress: () => router.push('/modal/create-circle') },
    { label: 'Join with an invite', icon: 'link-outline', onPress: () => router.push('/modal/join-circle') },
    { label: 'Find circles', icon: 'search-outline', onPress: () => router.push('/discover') },
  ] : [
    { label: 'New post', icon: 'create-outline', onPress: () => router.push('/modal/new-post') },
    { label: 'Add to a story', icon: 'aperture-outline', onPress: () => router.push('/modal/new-story') },
    { label: "Say you're free", icon: 'hand-left-outline', onPress: () => router.push('/modal/free') },
    { label: 'Start a plan', icon: 'calendar-outline', onPress: () => router.push('/modal/new-plan') },
    { label: 'New circle', icon: 'people-outline', onPress: () => router.push('/modal/create-circle') },
  ];
  const tab = (t: (typeof TABS)[number]) => {
    const index = state.routes.findIndex((r: any) => r.name === t.name), on = state.index === index;
    return (
      <Pressable key={t.name} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${t.label}${t.name === 'circles' && unread ? `, ${unread} new` : ''}`}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: state.routes[index].key, canPreventDefault: true });
          if (!on && !event.defaultPrevented) navigation.navigate(t.name);
        }} style={s.tab}>
        {t.name === 'profile' ? <View style={[s.me, on && { borderColor: Ink.text }]}><Face face={user} size={24} /></View>
          : <Ionicons name={on ? t.icon : (`${t.icon}-outline` as any)} size={24} color={on ? Ink.text : Ink.muted} />}
        <T as="small" color={on ? Ink.text : Ink.muted} style={{ fontSize: 12, lineHeight: 15 }}>{t.label}</T>
        {t.name === 'circles' && unread > 0 && <View style={s.dot} />}
      </Pressable>
    );
  };
  return (
    <View style={[s.wrap, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={s.bar} accessibilityRole="tablist">
        {TABS.slice(0, 2).map(tab)}
        <Pressable accessibilityRole="button" accessibilityLabel="Add something" onPress={() => setAdding(true)} style={({ pressed }) => [s.add, pressed && { opacity: 0.8 }]}>
          <Ionicons name="add" size={30} color={Ink.text} />
        </Pressable>
        {TABS.slice(2).map(tab)}
      </View>
      <ActionMenu title="What's up?" actions={adding ? actions : null} onClose={() => setAdding(false)} />
    </View>
  );
}

export default function TabsLayout() {
  const { isAuthenticated, isLoading } = useAuth();
  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace('/login');
  }, [isAuthenticated, isLoading]);
  return (
    <Tabs initialRouteName="home" tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: Ink.white } }}>
      {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />)}
    </Tabs>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingTop: 7, backgroundColor: '#141318', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#2C2A33' },
  bar: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 480, height: 56, paddingHorizontal: 8 },
  tab: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 3 },
  add: { width: 50, height: 50, borderRadius: 25, backgroundColor: Ink.accent, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 },
  me: { borderRadius: 15, borderWidth: 2, borderColor: 'transparent', margin: -2 },
  dot: { position: 'absolute', top: 5, right: '28%', width: 9, height: 9, borderRadius: 5, backgroundColor: Ink.dot },
});
