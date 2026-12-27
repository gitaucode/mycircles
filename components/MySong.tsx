import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SongCard } from './Songs';
import { ActionMenu, IconButton, T } from './ui';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { hasClip } from '../lib/music';
import { pickSong } from '../lib/pickSong';
import { useToast } from '../providers/ToastProvider';

// The song on your page. It waits for a tap: nobody likes sudden sound in a quiet room.
export default function MySong() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  async function save(song: string | null) {
    setBusy(true);
    try { await updateUser({ song }); toast.show(song ? 'That is your song now' : 'Song taken off your page', 'success'); }
    catch (e: any) { toast.show(e?.message ?? 'Not saved. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  async function choose() {
    const song = await pickSong('Pick');
    if (song && !hasClip(song)) toast.show('Pick one from the search, so people can hear it on your page.', 'info');
    else if (song) save(song.url);
  }
  if (!user?.song) {
    return (
      <Pressable accessibilityRole="button" disabled={busy} onPress={choose} style={({ pressed }) => [s.add, (pressed || busy) && { opacity: 0.7 }]}>
        <View style={s.note}><Ionicons name="musical-notes" size={20} color={Ink.on} /></View>
        <View style={{ flex: 1 }}><T as="label">{busy ? 'Adding your song…' : 'Add your song'}</T><T as="small" color={Ink.muted}>One song that says it all, on your page</T></View>
        <Ionicons name="chevron-forward" size={18} color={Ink.muted} />
      </Pressable>
    );
  }
  return (
    <View style={{ marginHorizontal: 16, gap: 9, opacity: busy ? 0.6 : 1 }}>
      <T as="label">Your song</T>
      <SongCard song={user.song} wide extra={<IconButton icon="ellipsis-horizontal" label="Change your song" size={20} disabled={busy} onPress={() => setMenu(true)} />} />
      <ActionMenu title={user.song.title} onClose={() => setMenu(false)} actions={menu ? [
        { label: 'Pick another song', icon: 'musical-notes-outline', onPress: choose },
        { label: 'Take it off your page', icon: 'trash-outline', danger: true, onPress: () => save(null) },
      ] : null} />
    </View>
  );
}

const s = StyleSheet.create({
  add: { flexDirection: 'row', alignItems: 'center', gap: 13, marginHorizontal: 16, padding: 14, borderRadius: 24, backgroundColor: Ink.raised },
  note: { width: 46, height: 46, borderRadius: 14, backgroundColor: Ink.accent, alignItems: 'center', justifyContent: 'center' },
});
