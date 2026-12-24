import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Backdrop, Button, Cover, glass, T } from '../../components/ui';
import Pull from '../../components/Pull';
import { Ink } from '../../constants/theme';
import { getPlaylists, Playlist } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';

export default function MusicScreen() {
  const { circles } = useCircles();
  const [lists, setLists] = useState<Playlist[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => getPlaylists().then((l) => { setLists(l); setFailed(false); return true; }).catch(() => { setFailed(true); return false; }), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const shown = (lists ?? []).flatMap((list) => { const circle = circles.find((c) => c.id === list.circleId); return circle ? [{ list, circle }] : []; });
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={{ coverUri: shown[0]?.list.thumbs[0], gradientIndex: 4 }} dim={0.42} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <Pull onRefresh={load}>
        <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={Ink.text} />}>
          <View style={s.head}><T as="title" accessibilityRole="header">Music</T></View>
          {!lists && !failed && <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} />}
          {failed && !lists && <View style={s.empty}><T as="heading">Could not load your music</T><Button label="Try again" onPress={load} /></View>}
          {shown.map(({ list, circle }) => {
            const song = list.top ?? list.latest;
            return (
              <Pressable key={circle.id} accessibilityRole="button" accessibilityLabel={`${circle.name} playlist, ${list.count} songs`} onPress={() => router.push(`/music/${circle.id}`)}
                style={({ pressed }) => [s.list, glass, pressed && { opacity: 0.85 }]}>
                <View style={s.art}>
                  {list.thumbs.length >= 4 ? list.thumbs.map((uri, i) => <View key={i} style={{ width: '50%', height: '50%' }}><Cover circle={{ coverUri: uri }} /></View>)
                    : <Cover circle={list.thumbs[0] ? { coverUri: list.thumbs[0] } : circle} />}
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <T as="heading" numberOfLines={1}>{circle.name}</T>
                  <T as="small" color={Ink.soft}>{list.count} {list.count === 1 ? 'song' : 'songs'}</T>
                  <View style={{ marginTop: 5 }}>
                    <T as="small" color={Ink.text}>{list.top ? 'Leading this week' : 'Newest'}</T>
                    <T as="small" color={Ink.soft} numberOfLines={1}>{song.title}{song.by ? `, ${song.by}` : ''}</T>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Ink.soft} />
              </Pressable>
            );
          })}
          {lists && shown.length === 0 && (
            <View style={s.empty}>
              <T as="heading" style={{ textAlign: 'center' }}>No songs yet</T>
              <T color={Ink.soft} style={{ textAlign: 'center' }}>Paste a Spotify, Apple Music or YouTube link in any chat. Each circle gets a playlist that builds itself.</T>
            </View>
          )}
        </ScrollView>
        </Pull>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: 14, paddingBottom: 120, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  head: { minHeight: 62, justifyContent: 'center', paddingLeft: 8 },
  list: { flexDirection: 'row', alignItems: 'center', gap: 15, borderRadius: 30, padding: 12, paddingRight: 16 },
  art: { width: 104, height: 104, borderRadius: 22, overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap', backgroundColor: Ink.wash },
  empty: { alignItems: 'center', gap: 8, padding: 30, paddingTop: 60 },
});
