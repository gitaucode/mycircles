import { MiniPlayer } from '../../components/Songs';
import { hasClip, play, toggle, useMusic } from '../../lib/music';
import { pickSong } from '../../lib/pickSong';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SongRow } from '../../components/LinkCard';
import { Backdrop, Button, Cover, glass, goBack, IconButton, T } from '../../components/ui';
import Pull from '../../components/Pull';
import { Ink } from '../../constants/theme';
import { getLink, getPlaylist, postMessage, Track, voteSong } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

const names = (track: Track) => track.pickedBy.map((n) => n.split(' ')[0]).slice(0, 3).join(' and ');

export default function PlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { circles } = useCircles();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [music, setMusic] = useState<{ songs: Track[]; top?: Track; lastWeek?: Track } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const circle = circles.find((c) => c.id === id);
  const load = useCallback(() => getPlaylist(id).then((m) => { setMusic(m); setFailed(false); return true; }).catch(() => { setFailed(true); return false; }), [id]);
  useEffect(() => { load(); }, [load]);

  async function vote(track: Track) {
    try { await voteSong(id, track.myVote ? null : track.url); await load(); }
    catch (e: any) { toast.show(e?.message ?? 'Vote not saved. Try again.', 'error'); }
  }
  // Adding a song says it in the chat too, so people hear about it.
  async function add() {
    const song = await pickSong('Add');
    if (!song) return;
    setBusy(true);
    try { await getLink(song.url).catch(() => null); await postMessage(id, { type: 'text', text: song.url }); await load(); toast.show('Added, and sent to the chat', 'success'); }
    catch (e: any) { toast.show(e?.message ?? 'Song not added. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  const songs = [...(music?.songs ?? [])].sort((a, b) => b.votes - a.votes), clips = songs.filter(hasClip);
  const { song: now, queue, playing } = useMusic();
  const going = playing && clips.some((x) => x.url === now?.url);
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={{ coverUri: songs.find((x) => x.thumb)?.thumb, gradientIndex: circle?.gradientIndex }} dim={0.42} />
      <Pull under onRefresh={load}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 110, paddingHorizontal: 14, gap: 16, width: '100%', maxWidth: 560, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        <IconButton icon="chevron-back" label="Back" back={Ink.glass} size={22} onPress={goBack} />
        <View style={{ alignItems: 'center', gap: 12 }}>
          <View style={s.cover}><Cover circle={circle} /></View>
          <View style={{ alignItems: 'center' }}>
            <T as="title" style={{ textAlign: 'center' }}>{circle?.name}</T>
            <T color={Ink.soft}>{songs.length} {songs.length === 1 ? 'song' : 'songs'}, picked by all of you</T>
          </View>
        </View>
        {music?.lastWeek && (
          <View style={[s.card, glass]}>
            <T as="label">Last week's song of the week</T>
            <SongRow link={music.lastWeek} note={`${names(music.lastWeek)} picked it`} />
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {clips.length > 0 && <Button label={going ? 'Pause' : 'Play all'} icon={going ? 'pause' : 'play'} onPress={() => (now && clips.some((x) => x.url === now.url) && queue.length ? toggle() : play(clips[0], clips))} style={{ flex: 1 }} />}
          <Button label="Add a song" kind={clips.length ? 'glass' : 'solid'} icon="add" busy={busy} onPress={add} style={{ flex: 1 }} />
        </View>
        {!music && (failed ? <Button label="Could not load. Try again" kind="glass" onPress={load} /> : <ActivityIndicator color={Ink.text} style={{ marginTop: 20 }} />)}
        {songs.length > 0 && (
          <View style={[s.card, glass]}>
            <View><T as="heading">Song of the week</T><T as="small" color={Ink.soft}>One vote each. It starts again on Monday.</T></View>
            {songs.map((track) => (
              <View key={track.url} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}><SongRow link={track} queue={clips} note={`${track.by ? `${track.by}, ` : ''}${names(track)}'s pick`} /></View>
                <Pressable accessibilityRole="button" accessibilityLabel={`${track.myVote ? 'Take back your vote for' : 'Vote for'} ${track.title}`} onPress={() => vote(track)} style={[s.vote, track.myVote && { backgroundColor: Ink.text }]}>
                  <Ionicons name={track.myVote ? 'heart' : 'heart-outline'} size={19} color={track.myVote ? '#E0322A' : Ink.text} />
                  {track.votes > 0 && <T as="label" color={track.myVote ? Ink.white : Ink.text} style={{ fontSize: 14 }}>{track.votes}</T>}
                </Pressable>
              </View>
            ))}
          </View>
        )}
        {music && songs.length === 0 && <T color={Ink.soft} style={{ textAlign: 'center', padding: 20 }}>Every song shared in the chat or picked for a plan lands here.</T>}
      </ScrollView>
      </Pull>
      <MiniPlayer style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 12, maxWidth: 520, marginHorizontal: 'auto' }} />
    </View>
  );
}

const s = StyleSheet.create({
  cover: { width: 150, height: 150, borderRadius: 40, overflow: 'hidden' },
  card: { borderRadius: 30, padding: 16, gap: 14 },
  vote: { minWidth: 46, height: 46, paddingHorizontal: 12, borderRadius: 23, backgroundColor: Ink.glass, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
});
