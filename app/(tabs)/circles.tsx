import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActionMenu, Button, Cluster, Cover, IconButton, T } from '../../components/ui';
import Pull from '../../components/Pull';
import RightNow from '../../components/RightNow';
import { Font, Ink } from '../../constants/theme';
import { ActiveMoment, getActiveMoments, getHome, getYou, Home, Upcoming } from '../../data/api';
import { Circle } from '../../data/mockData';
import { useCircles } from '../../hooks/useCircles';
import { listTime, plainLinks, soon } from '../../lib/ago';
import { setWaiting } from '../../lib/waiting';

// The photo opens the circle. The bubble goes straight to its chat, because that is what people come back for most.
function CircleCard({ circle, next }: { circle: Circle; next?: Upcoming }) {
  const unread = circle.unreadCount ?? 0, last = circle.lastMessage ? plainLinks(circle.lastMessage) : circle.memberCount === 1 ? 'Just you so far' : 'No messages yet';
  return (
    <View style={s.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${circle.name}, ${circle.memberCount} ${circle.memberCount === 1 ? 'person' : 'people'}`} onPress={() => router.push(`/circle/${circle.id}/detail`)} style={({ pressed }) => [StyleSheet.absoluteFill, pressed && { opacity: 0.88 }]}>
        <Cover circle={circle} />
        <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0.1)', 'rgba(10,8,14,0.35)', 'rgba(10,8,14,0.92)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        {circle.coverUri ? <View style={s.faces}><Cluster faces={circle.faces} size={42} edge="rgba(255,255,255,0.9)" /></View> : null}
        <View style={s.words}>
          <T as="title" numberOfLines={1} style={{ fontSize: 26, lineHeight: 30 }}>{circle.name}</T>
          {next ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ionicons name="calendar" size={14} color={Ink.text} /><T as="small" numberOfLines={1} style={{ flex: 1, color: Ink.text, fontFamily: Font.strong }}>{next.title}, {soon(next.startsAt)}</T></View>
          ) : <T as="small" color={Ink.soft} numberOfLines={1}>{circle.memberCount} {circle.memberCount === 1 ? 'person' : 'people'}</T>}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${circle.name} chat${unread ? `, ${unread} new` : ''}`} onPress={() => router.push(`/circle/${circle.id}/chat`)} style={({ pressed }) => [s.chat, pressed && { opacity: 0.8 }]}>
        <Ionicons name={unread ? 'chatbubble' : 'chatbubble-outline'} size={19} color={Ink.text} />
        <T numberOfLines={1} color={unread ? Ink.text : Ink.soft} style={{ flex: 1, fontSize: 15, lineHeight: 20, ...(unread ? { fontFamily: Font.medium } : null) }}>{last}</T>
        {unread ? <View style={s.count}><T style={{ fontSize: 13, lineHeight: 17, fontFamily: Font.strong }}>{unread > 99 ? '99+' : unread}</T></View>
          : <T as="small" color={Ink.muted} style={{ fontSize: 13 }}>{listTime(circle.lastMessageAt)}</T>}
      </Pressable>
    </View>
  );
}

// Your people, and what you are doing together. Everything a circle has is one tap in.
export default function CirclesScreen() {
  const { circles, isLoading, error, refresh } = useCircles();
  const [now, setNow] = useState<{ home: Home; coming: Upcoming[]; cameras: ActiveMoment[] } | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const load = useCallback(async () => {
    try {
      const [home, you, cameras] = await Promise.all([getHome(), getYou(), getActiveMoments()]);
      setNow({ home, coming: you.upcoming, cameras }); setWaiting(home, cameras);
      return true;
    } catch { return false; }
  }, []);
  useFocusEffect(useCallback(() => {
    const both = () => { load(); refresh(); };
    load();
    const timer = setInterval(both, 20000);
    return () => clearInterval(timer);
  }, [load, refresh]));
  const none = circles.length === 0, find = (query ?? '').trim().toLowerCase();
  const shown = [...circles].sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '')).filter((c) => c.name.toLowerCase().includes(find));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top']}>
      <View style={s.head}>
        {query === null ? <T as="title" accessibilityRole="header" style={{ flex: 1 }}>Circles</T> : (
          <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel="Search circles" autoFocus value={query} onChangeText={setQuery} placeholder="Search your circles" placeholderTextColor={Ink.muted} style={s.search} />
        )}
        {circles.length > 5 || query !== null ? <IconButton icon={query === null ? 'search' : 'close'} label={query === null ? 'Search' : 'Close search'} size={22} onPress={() => setQuery(query === null ? '' : null)} /> : null}
        {query === null && <IconButton icon="add" label="Start or join a circle" color={Ink.white} back={Ink.text} onPress={() => setAdding(true)} />}
      </View>
      <Pull onRefresh={async () => { load(); return refresh(); }}>
        <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={false} onRefresh={() => { load(); refresh(); }} tintColor={Ink.text} />}>
          {query === null && now && <RightNow {...now} onChange={load} />}
          {shown.map((circle) => <CircleCard key={circle.id} circle={circle} next={now?.coming.find((p) => p.circleId === circle.id)} />)}
          {!none && !shown.length && <T color={Ink.soft} style={{ textAlign: 'center', padding: 30 }}>No circle called "{query}"</T>}
          {none && (isLoading ? <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} /> : (
            <View style={s.empty}>
              <T as="heading" style={{ textAlign: 'center' }}>{error ? 'Could not load your circles' : 'Start with your people'}</T>
              <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>{error ? 'Check your connection, then try again.' : 'A circle is a private place for your friends, family or campus crew: one chat, your plans and your photos.'}</T>
              {error ? <Button label="Try again" onPress={refresh} /> : <><Button label="Start a circle" onPress={() => router.push('/modal/create-circle')} /><Button label="I have an invite" kind="quiet" onPress={() => router.push('/modal/join-circle')} /></>}
            </View>
          ))}
          {query === null && !(none && isLoading) && (
            <Pressable accessibilityRole="button" onPress={() => router.push('/discover')} style={({ pressed }) => [s.find, pressed && { opacity: 0.7 }]}>
              <Ionicons name="compass-outline" size={23} color={Ink.text} />
              <T as="label" style={{ flex: 1 }}>Find circles to join</T>
              <Ionicons name="chevron-forward" size={18} color={Ink.muted} />
            </Pressable>
          )}
        </ScrollView>
      </Pull>
      <ActionMenu title="Circles" onClose={() => setAdding(false)} actions={adding ? [
        { label: 'New circle', icon: 'people-outline', onPress: () => router.push('/modal/create-circle') },
        { label: 'Join with an invite', icon: 'link-outline', onPress: () => router.push('/modal/join-circle') },
        { label: 'Find circles', icon: 'compass-outline', onPress: () => router.push('/discover') },
      ] : null} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 62, paddingLeft: 18, paddingRight: 14, width: '100%', maxWidth: 600, alignSelf: 'center' },
  search: { flex: 1, height: 46, borderRadius: 23, paddingHorizontal: 18, backgroundColor: '#211F27', fontFamily: Font.regular, fontSize: 16, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null) },
  page: { paddingTop: 4, paddingBottom: 120, gap: 14, width: '100%', maxWidth: 600, alignSelf: 'center' },
  card: { height: 232, marginHorizontal: 16, borderRadius: 30, overflow: 'hidden', backgroundColor: '#1D1B21', justifyContent: 'flex-end' },
  faces: { position: 'absolute', top: 14, right: 14 },
  words: { position: 'absolute', left: 18, right: 18, bottom: 66, gap: 3 },
  chat: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, margin: 8, paddingLeft: 15, paddingRight: 13, borderRadius: 23, backgroundColor: 'rgba(46,42,54,0.82)' },
  count: { minWidth: 25, height: 25, borderRadius: 13, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.accent, marginRight: -3 },
  find: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 54, marginHorizontal: 16, paddingHorizontal: 6 },
  empty: { alignItems: 'center', gap: 10, paddingHorizontal: 32, paddingTop: 60, paddingBottom: 20 },
});
