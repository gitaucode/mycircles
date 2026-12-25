import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActionMenu, Backdrop, Button, Cluster, Cover, glass, IconButton, T } from '../../components/ui';
import Pull from '../../components/Pull';
import { Font, Ink } from '../../constants/theme';
import { Circle } from '../../data/mockData';
import { useCircles } from '../../hooks/useCircles';

function when(iso?: string) {
  if (!iso) return '';
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString([], days < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
}

const named = (text: string) => text.replace(/https?:\/\/(\S+)/g, (_, at) => (/tiktok/.test(at) ? 'a TikTok' : /spotify|music\./.test(at) ? 'a song' : /youtu/.test(at) ? 'a video' : 'a link'));
const preview = (circle: Circle) => (circle.lastMessage ? named(circle.lastMessage) : null) ?? (circle.memberCount === 1 ? 'Just you so far' : 'No messages yet');
const open = (circle: Circle) => router.push(`/circle/${circle.id}/chat`);

// The circle with the latest news, big enough to feel like walking into the room. The rest follow as a list.
function CircleCard({ circle, height }: { circle: Circle; height: number }) {
  const unread = circle.unreadCount ?? 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${circle.name}${unread ? `, ${unread} new` : ''}`} onPress={() => open(circle)} style={({ pressed }) => [s.card, { height, opacity: pressed ? 0.9 : 1 }]}>
      <Cover circle={circle} />
      <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.5)', 'rgba(10,8,14,0.92)']} locations={[0.3, 0.62, 1]} style={StyleSheet.absoluteFill} />
      {unread > 0 && <View style={s.badge}><View style={s.dot} /><T as="label" style={{ fontSize: 14 }}>{unread > 99 ? '99+' : unread} new</T></View>}
      <View style={s.words}>
        <View style={{ flex: 1, gap: 2 }}>
          <T as="title" numberOfLines={2} style={{ fontSize: 30, lineHeight: 33 }}>{circle.name}</T>
          <T numberOfLines={1} color={Ink.soft}>{preview(circle)}</T>
        </View>
        {circle.coverUri && <Cluster faces={circle.faces} size={48} edge="rgba(255,255,255,0.9)" />}
      </View>
    </Pressable>
  );
}

function CircleRow({ circle }: { circle: Circle }) {
  const unread = circle.unreadCount ?? 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${circle.name}${unread ? `, ${unread} new` : ''}`} onPress={() => open(circle)}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: Ink.glass }]}>
      <View style={s.thumb}><Cover circle={circle} /></View>
      <View style={{ flex: 1, gap: 1 }}>
        <T as="label" numberOfLines={1} style={{ fontFamily: unread ? Font.strong : Font.medium }}>{circle.name}</T>
        <T numberOfLines={1} color={unread ? Ink.text : Ink.soft} style={{ fontSize: 15, lineHeight: 20 }}>{preview(circle)}</T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 8 }}>
        <T as="small" color={Ink.soft} style={{ fontSize: 13 }}>{when(circle.lastMessageAt)}</T>
        <View style={[s.dot, !unread && { backgroundColor: 'transparent' }]} />
      </View>
    </Pressable>
  );
}

export default function CirclesScreen() {
  const { circles: all, isLoading, error, refresh } = useCircles();
  // Whatever is waiting for you comes first.
  const circles = useMemo(() => [...all].sort((a, b) => Number(Boolean(b.unreadCount)) - Number(Boolean(a.unreadCount))), [all]);
  const { height } = useWindowDimensions();
  const [query, setQuery] = useState<string | null>(null); // null: search is closed
  const [adding, setAdding] = useState(false);
  useFocusEffect(useCallback(() => {
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, [refresh]));

  const wanted = query?.trim().toLowerCase();
  const shown = wanted ? circles.filter((c) => c.name.toLowerCase().includes(wanted)) : circles;
  const none = circles.length === 0;
  const [first, ...rest] = circles;
  const list = query === null ? rest : shown;
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={first ?? { gradientIndex: 0 }} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={s.head}>
          {query === null ? <T as="title" accessibilityRole="header" style={{ flex: 1 }}>Chats</T> : (
            <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" autoFocus accessibilityLabel="Search circles" value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={Ink.soft} style={[s.search, glass]} />
          )}
          {circles.length > 1 && <IconButton icon={query === null ? 'search-outline' : 'close-outline'} label={query === null ? 'Search' : 'Close search'} back={Ink.glass} size={21} onPress={() => setQuery(query === null ? '' : null)} />}
          <IconButton icon="add" size={26} label="Start or join a circle" color={Ink.white} back={Ink.text} onPress={() => setAdding(true)} />
        </View>
        <Pull onRefresh={refresh}>
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={Ink.text} />}>
          {first && query === null && <CircleCard circle={first} height={Math.max(250, Math.min(height * (rest.length ? 0.36 : 0.52), 440))} />}
          {!none && (list.length > 0 || query !== null) && (
            <View style={[s.list, glass]}>
              {list.map((circle) => <CircleRow key={circle.id} circle={circle} />)}
              {list.length === 0 && <T color={Ink.soft} style={{ textAlign: 'center', padding: 30 }}>No circle called "{query}"</T>}
            </View>
          )}
          {!none && (
            <Pressable accessibilityRole="button" onPress={() => router.push('/discover')} style={({ pressed }) => [s.find, pressed && { opacity: 0.7 }]}>
              <Ionicons name="compass-outline" size={22} color={Ink.text} />
              <T as="label" style={{ flex: 1 }}>Find circles to join</T>
              <Ionicons name="chevron-forward" size={18} color={Ink.soft} />
            </Pressable>
          )}
          {none && isLoading && <ActivityIndicator color={Ink.text} style={{ marginTop: 80 }} />}
          {none && !isLoading && (
            <View style={s.empty}>
              <T as="title" style={{ textAlign: 'center' }}>{error ? 'Could not reach your circles' : 'No circles yet'}</T>
              <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 14 }}>
                {error ? 'Check your connection, then try again.' : 'Start one with a few people you talk to every day, or join one with an invite.'}
              </T>
              {error ? <Button label="Try again" onPress={refresh} /> : (
                <View style={{ gap: 8, alignSelf: 'stretch' }}>
                  <Button label="New circle" onPress={() => router.push('/modal/create-circle')} />
                  <Button label="Join with an invite" kind="glass" onPress={() => router.push('/modal/join-circle')} />
                  <Button label="Find circles" kind="glass" onPress={() => router.push('/discover')} />
                </View>
              )}
            </View>
          )}
        </ScrollView>
        </Pull>
      </SafeAreaView>
      <ActionMenu title="Circles" onClose={() => setAdding(false)} actions={adding ? [
        { label: 'New circle', icon: 'people-outline', onPress: () => router.push('/modal/create-circle') },
        { label: 'Join with an invite', icon: 'link-outline', onPress: () => router.push('/modal/join-circle') },
        { label: 'Find circles', icon: 'compass-outline', onPress: () => router.push('/discover') },
      ] : null} />
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 68, paddingLeft: 22, paddingRight: 16 },
  search: { flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 18, marginLeft: -6, fontFamily: Font.regular, fontSize: 16, color: Ink.text },
  page: { paddingBottom: 120, gap: 14, flexGrow: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  card: { marginHorizontal: 16, borderRadius: 32, overflow: 'hidden', borderWidth: 1, borderColor: Ink.glassEdge, backgroundColor: Ink.raised },
  badge: { position: 'absolute', top: 16, left: 16, flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 13, borderRadius: 17, backgroundColor: 'rgba(10,8,14,0.6)' },
  words: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 14, padding: 20 },
  find: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 52, marginHorizontal: 16, paddingHorizontal: 22 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Ink.dot },
  list: { marginHorizontal: 16, borderRadius: 30, paddingVertical: 8, overflow: 'hidden', width: 'auto', maxWidth: 680 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 9, paddingHorizontal: 14 },
  thumb: { width: 50, height: 50, borderRadius: 25, overflow: 'hidden' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32, paddingBottom: 90 },
});
