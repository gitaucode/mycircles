import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ActionMenu, Button, Cover, IconButton, T } from '../../components/ui';
import CircleCard, { newsOf, Now } from '../../components/CircleCard';
import Pull from '../../components/Pull';
import { Font, Ink } from '../../constants/theme';
import { getActiveMoments, getHome, getYou } from '../../data/api';
import { Circle } from '../../data/mockData';
import { useCircles } from '../../hooks/useCircles';
import { setWaiting } from '../../lib/waiting';
import { useToast } from '../../providers/ToastProvider';

const GAP = 12, SIDE = 16, SMALL = 58, STEP = SMALL + 13;
const END = 'end'; // the last card, for starting or finding another circle
const latest = (list: Circle[]) => [...list].sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '')).map((c) => c.id);

// Your circles, one at a time. Swipe for the next, or tap its photo at the top.
export default function CirclesScreen() {
  const { circles, isLoading, error, refresh } = useCircles();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const page = Math.min(600, useWindowDimensions().width);
  const [room, setRoom] = useState(0); // how tall the space under the title is
  const [now, setNow] = useState<Now | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  // The order is set when you arrive, so a new message never moves a card you are looking at.
  const [order, setOrder] = useState(() => latest(circles));
  const [at, setAt] = useState(0);
  const looking = useRef<string | undefined>(order[0]), arriving = useRef(true);
  const cards = useRef<FlatList<string>>(null), rail = useRef<ScrollView>(null);
  const width = page - SIDE * 2 - 28, step = width + GAP;
  const many = circles.length > 1;
  const height = Math.max(250, room - (many ? SMALL + 30 : 6) - (56 + 7 + Math.max(insets.bottom, 8)) - 14);

  useEffect(() => {
    if (!circles.length) { setOrder([]); looking.current = undefined; return; }
    const added = circles.filter((c) => !order.includes(c.id)), left = order.filter((id) => !circles.some((c) => c.id === id));
    if (!arriving.current && !added.length && !left.length) return;
    arriving.current = false;
    if (order.length && added.length === 1) looking.current = added[0].id; // one you just started or joined
    const next = latest(circles);
    setOrder((was) => (was.join() === next.join() ? was : next));
  }, [circles]);
  const ids = [...order.filter((id) => circles.some((c) => c.id === id)), END];
  // Stay on the same circle when its place changes, or the screen turns.
  useEffect(() => {
    const index = Math.max(0, ids.indexOf(looking.current ?? ''));
    setAt(index);
    const timer = setTimeout(() => cards.current?.scrollToOffset({ offset: index * step, animated: false }), 0);
    return () => clearTimeout(timer);
  }, [order, step, query === null, room > 0]);
  useEffect(() => { rail.current?.scrollTo({ x: Math.max(0, SIDE + at * STEP + SMALL / 2 - page / 2), animated: true }); }, [at, page]);
  function go(index: number) { looking.current = ids[index]; setAt(index); cards.current?.scrollToOffset({ offset: index * step, animated: true }); }

  const load = useCallback(async () => {
    try {
      const [home, you, cameras] = await Promise.all([getHome(), getYou(), getActiveMoments()]);
      setNow({ home, coming: you.upcoming, cameras }); setWaiting(home, cameras);
      return true;
    } catch { return false; }
  }, []);
  useFocusEffect(useCallback(() => {
    arriving.current = true;
    load();
    const timer = setInterval(() => { load(); refresh(); }, 20000);
    return () => clearInterval(timer);
  }, [load, refresh]));
  const again = () => { arriving.current = true; load(); return refresh(); };

  const find = (query ?? '').trim().toLowerCase(), found = circles.filter((c) => c.name.toLowerCase().includes(find));
  const news = new Map(circles.map((c) => [c.id, newsOf(c, now, (words) => toast.show(words, 'success'))]));
  const card = (id: string) => {
    const circle = circles.find((c) => c.id === id);
    if (circle) return <CircleCard circle={circle} news={news.get(id)!} width={width} height={height} onChange={load} />;
    return (
      <View style={[s.end, { width, height }]}>
        <T as="title" style={{ textAlign: 'center' }}>Room for one more?</T>
        <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 10 }}>Family, campus, the football crew. Give each one its own circle.</T>
        <Button label="New circle" onPress={() => router.push('/modal/create-circle')} />
        <Button label="Find circles to join" kind="quiet" onPress={() => router.push('/discover')} />
      </View>
    );
  };
  const small = (id: string, index: number) => {
    const circle = circles.find((c) => c.id === id), on = at === index, unread = circle?.unreadCount ?? 0, live = news.get(id)?.some((n) => n.hot || n.button);
    return (
      <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={circle ? `Go to ${circle.name}${unread ? `, ${unread} new` : live ? ', something is on' : ''}` : 'Add another circle'} onPress={() => go(index)} style={{ width: SMALL, height: SMALL }}>
        <View style={[s.small, !on && { opacity: 0.66 }]}>{circle ? <Cover small circle={circle} /> : <Ionicons name="add" size={26} color={Ink.text} />}</View>
        {on && <View pointerEvents="none" style={s.ring} />}
        {unread || live ? <View style={s.dot} /> : null}
      </Pressable>
    );
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top']}>
      <View style={s.head}>
        {query === null ? <T as="title" accessibilityRole="header" style={{ flex: 1 }}>Circles</T> : (
          <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel="Search circles" autoFocus value={query} onChangeText={setQuery} placeholder="Search your circles" placeholderTextColor={Ink.muted} style={s.search} />
        )}
        {circles.length > 5 || query !== null ? <IconButton icon={query === null ? 'search' : 'close'} label={query === null ? 'Search' : 'Close search'} size={22} onPress={() => setQuery(query === null ? '' : null)} /> : null}
        {query === null && <IconButton icon="add" label="Start or join a circle" color={Ink.white} back={Ink.text} onPress={() => setAdding(true)} />}
      </View>
      <Pull onRefresh={again}>
        <ScrollView onLayout={(e) => setRoom(e.nativeEvent.layout.height)} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={false} onRefresh={again} tintColor={Ink.text} />}>
          {query !== null ? (
            <View style={{ paddingHorizontal: 12, paddingBottom: 100 }}>
              {found.map((c) => (
                <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name} onPress={() => { looking.current = c.id; setQuery(null); }} style={({ pressed }) => [s.row, pressed && { backgroundColor: Ink.raised }]}>
                  <View style={s.small}><Cover small circle={c} /></View>
                  <T as="label" numberOfLines={1} style={{ flex: 1, fontSize: 17 }}>{c.name}</T>
                  {c.unreadCount ? <View style={[s.dot, { position: 'relative', top: 0, right: 0 }]} /> : null}
                </Pressable>
              ))}
              {!found.length && <T color={Ink.soft} style={{ textAlign: 'center', padding: 30 }}>No circle called "{query}"</T>}
            </View>
          ) : circles.length ? room > 0 && (
            <>
              {many && <ScrollView ref={rail} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.rail}>{ids.map(small)}</ScrollView>}
              <FlatList ref={cards} horizontal data={ids} keyExtractor={(id) => id} renderItem={({ item }) => <View style={SNAP}>{card(item)}</View>} extraData={[news, width, height]}
                getItemLayout={(_, index) => ({ length: step, offset: SIDE + index * step, index })} snapToInterval={step} decelerationRate="fast" disableIntervalMomentum showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16} onScroll={(e) => { const index = Math.min(ids.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / step))); if (index !== at) { looking.current = ids[index]; setAt(index); } }}
                style={[{ flexGrow: 0 }, SWIPE]} contentContainerStyle={{ gap: GAP, paddingLeft: SIDE, paddingRight: page - SIDE - width }} />
            </>
          ) : isLoading ? <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} /> : (
            <View style={s.empty}>
              <T as="heading" style={{ textAlign: 'center' }}>{error ? 'Could not load your circles' : 'Start with your people'}</T>
              <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>{error ? 'Check your connection, then try again.' : 'A circle is a private place for your friends, family or campus crew: one chat, your plans and your photos.'}</T>
              {error ? <Button label="Try again" onPress={refresh} /> : (
                <>
                  <Button label="Start a circle" onPress={() => router.push('/modal/create-circle')} />
                  <Button label="I have an invite" kind="quiet" onPress={() => router.push('/modal/join-circle')} />
                  <Button label="Find circles to join" kind="quiet" onPress={() => router.push('/discover')} />
                </>
              )}
            </View>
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

// Browsers stop on each card with their own rule; phones use snapToInterval.
const web = Platform.OS === 'web';
const SWIPE = web ? { scrollSnapType: 'x mandatory', scrollPaddingLeft: SIDE } as any : null;
const SNAP = web ? { scrollSnapAlign: 'start' } as any : null;
const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 62, paddingLeft: 18, paddingRight: 14, width: '100%', maxWidth: 600, alignSelf: 'center' },
  search: { flex: 1, height: 46, borderRadius: 23, paddingHorizontal: 18, backgroundColor: Ink.field, fontFamily: Font.regular, fontSize: 16, color: Ink.text, ...(web ? { outlineStyle: 'none' } as any : null) },
  page: { paddingBottom: 14, width: '100%', maxWidth: 600, alignSelf: 'center' },
  rail: { gap: 13, paddingHorizontal: SIDE + 3, paddingTop: 8, paddingBottom: 20 },
  small: { width: SMALL, height: SMALL, borderRadius: 21, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.wash },
  ring: { position: 'absolute', top: -5, left: -5, right: -5, bottom: -5, borderRadius: 26, borderWidth: 2.5, borderColor: Ink.text },
  dot: { position: 'absolute', top: -3, right: -3, width: 15, height: 15, borderRadius: 8, borderWidth: 3, borderColor: Ink.white, backgroundColor: Ink.accent },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 74, paddingHorizontal: 8, borderRadius: 22 },
  end: { borderRadius: 36, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 28, backgroundColor: Ink.raised },
  empty: { alignItems: 'center', gap: 10, paddingHorizontal: 32, paddingTop: 60, paddingBottom: 20 },
});
