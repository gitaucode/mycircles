import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Backdrop, Button, Cluster, Cover, glass, IconButton, T } from '../../components/ui';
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

function CircleCard({ circle, width, height }: { circle: Circle; width: number; height: number }) {
  const unread = circle.unreadCount ?? 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${circle.name}${unread ? `, ${unread} new` : ''}`} onPress={() => open(circle)}
      style={({ pressed }) => [s.card, { width, height, opacity: pressed ? 0.9 : 1 }, snapChild]}>
      <Cover circle={circle} />
      <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.55)', 'rgba(10,8,14,0.92)']} locations={[0.35, 0.66, 1]} style={StyleSheet.absoluteFill} />
      {unread > 0 && <View style={s.badge}><View style={s.dot} /><T as="label" style={{ fontSize: 14 }}>{unread > 99 ? '99+' : unread} new</T></View>}
      <View style={s.words}>
        {circle.coverUri && <Cluster faces={circle.faces} size={56} edge="rgba(255,255,255,0.9)" />}
        <T as="title" numberOfLines={2} style={{ textAlign: 'center', fontSize: 32, lineHeight: 35 }}>{circle.name}</T>
        <T numberOfLines={2} color={Ink.soft} style={{ textAlign: 'center' }}>{preview(circle)}</T>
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

// react-native-web has no snapToInterval, so the browser version snaps with CSS.
const snapParent = Platform.OS === 'web' ? ({ scrollSnapType: 'x mandatory' } as any) : null;
const snapChild = Platform.OS === 'web' ? ({ scrollSnapAlign: 'center' } as any) : null;
const GAP = 12;

export default function CirclesScreen() {
  const { circles: all, isLoading, error, refresh } = useCircles();
  // Whatever is waiting for you comes first.
  const circles = useMemo(() => [...all].sort((a, b) => Number(Boolean(b.unreadCount)) - Number(Boolean(a.unreadCount))), [all]);
  const { width, height } = useWindowDimensions();
  const [query, setQuery] = useState<string | null>(null); // null: search is closed
  const [at, setAt] = useState(0);
  useFocusEffect(useCallback(() => {
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, [refresh]));

  const wanted = query?.trim().toLowerCase();
  const shown = wanted ? circles.filter((c) => c.name.toLowerCase().includes(wanted)) : circles;
  const none = circles.length === 0;
  const cardWidth = Math.min(width - 72, 340);
  const cardHeight = Math.max(320, Math.min(height * 0.56, cardWidth * 1.5));
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={circles[Math.min(at, circles.length - 1)] ?? { gradientIndex: 0 }} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={s.head}>
          {query === null ? <T as="title" accessibilityRole="header" style={{ flex: 1 }}>Chats</T> : (
            <TextInput autoFocus accessibilityLabel="Search circles" value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={Ink.soft} style={[s.search, glass]} />
          )}
          {circles.length > 1 && <IconButton icon={query === null ? 'search-outline' : 'close-outline'} label={query === null ? 'Search' : 'Close search'} back={Ink.glass} size={21} onPress={() => setQuery(query === null ? '' : null)} />}
          <IconButton icon="compass-outline" label="Find circles" back={Ink.glass} size={22} onPress={() => router.push('/discover')} />
          <IconButton icon="add" size={26} label="New circle" color={Ink.white} back={Ink.text} onPress={() => router.push('/modal/create-circle')} />
        </View>
        <Pull onRefresh={refresh}>
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={Ink.text} />}>
          {!none && query === null && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={cardWidth + GAP} scrollEventThrottle={32}
              onScroll={(e) => setAt(Math.max(0, Math.min(circles.length - 1, Math.round(e.nativeEvent.contentOffset.x / (cardWidth + GAP)))))}
              style={[{ flexGrow: 0 }, snapParent]} contentContainerStyle={{ gap: GAP, paddingHorizontal: (width - cardWidth) / 2 }}>
              {circles.map((circle) => <CircleCard key={circle.id} circle={circle} width={cardWidth} height={cardHeight} />)}
            </ScrollView>
          )}
          {!none && (query !== null || circles.length > 1) && (
            <View style={[s.list, glass]}>
              {shown.map((circle) => <CircleRow key={circle.id} circle={circle} />)}
              {shown.length === 0 && <T color={Ink.soft} style={{ textAlign: 'center', padding: 30 }}>No circle called "{query}"</T>}
            </View>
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
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 68, paddingLeft: 22, paddingRight: 16 },
  search: { flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 18, marginLeft: -6, fontFamily: Font.regular, fontSize: 16, color: Ink.text },
  page: { paddingBottom: 120, gap: 18, flexGrow: 1 },
  card: { borderRadius: 36, overflow: 'hidden', borderWidth: 1, borderColor: Ink.glassEdge, backgroundColor: Ink.raised },
  badge: { position: 'absolute', top: 16, left: 16, flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 13, borderRadius: 17, backgroundColor: 'rgba(10,8,14,0.6)' },
  words: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 8, padding: 24 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: Ink.dot },
  list: { marginHorizontal: 16, borderRadius: 30, paddingVertical: 8, overflow: 'hidden', width: 'auto', maxWidth: 680 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 9, paddingHorizontal: 14 },
  thumb: { width: 50, height: 50, borderRadius: 25, overflow: 'hidden' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 32, paddingBottom: 90 },
});
