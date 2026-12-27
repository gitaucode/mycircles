import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, IconButton, T } from './ui';
import { pickSong } from '../lib/pickSong';
import { SongRow } from './LinkCard';
import { Ink } from '../constants/theme';
import { removePlanSong, setPlanSong, Song } from '../data/api';

// One song from each person going. `asking` opens the box, right after someone taps Going.
export default function Soundtrack({ planId, songs, me, canAdd, asking, onAsk, onChange }: {
  planId: string; songs: Song[]; me?: string; canAdd?: boolean; asking?: boolean; onAsk?: (open: boolean) => void; onChange?: () => Promise<unknown>;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = songs.find((song) => song.userId === me);
  if (!songs.length && !canAdd) return null;

  async function choose() {
    const song = await pickSong('Add');
    onAsk?.(false);
    if (!song) return;
    setBusy(true); setError('');
    try { await setPlanSong(planId, song.url); await onChange?.(); }
    catch (e: any) { setError(e?.message ?? 'Song not added. Try again.'); }
    finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true);
    try { await removePlanSong(planId); await onChange?.(); } catch { setError('Song not removed. Try again.'); } finally { setBusy(false); }
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <T as="label" style={{ flex: 1 }}>Soundtrack</T>
        {songs.length > 0 && <T as="small" color={Ink.soft}>{songs.length} {songs.length === 1 ? 'song' : 'songs'}</T>}
      </View>
      {songs.map((song) => (
        <View key={song.userId} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ flex: 1 }}><SongRow link={song} queue={songs} note={song.userId === me ? 'Your pick' : `${song.from.split(' ')[0]}'s pick`} /></View>
          {canAdd && song.userId === me && <IconButton icon="close" label="Remove your song" size={19} color={Ink.soft} disabled={busy} onPress={remove} />}
        </View>
      ))}
      {canAdd && asking && !mine ? (
        <View style={{ gap: 10 }}>
          <T color={Ink.soft}>What should we play? Everyone adds one.</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Not now" kind="glass" onPress={() => onAsk?.(false)} style={{ flex: 1 }} />
            <Button label="Pick a song" busy={busy} onPress={choose} style={{ flex: 1 }} />
          </View>
        </View>
      ) : canAdd ? (
        <Pressable accessibilityRole="button" disabled={busy} onPress={choose} style={{ minHeight: 44, justifyContent: 'center' }}>
          <T as="label" color={busy ? Ink.soft : Ink.text}>{busy ? 'Adding your song…' : mine ? 'Change your song' : '+ Add your song'}</T>
        </Pressable>
      ) : null}
      {error ? <T as="small" color={Ink.danger}>{error}</T> : null}
    </View>
  );
}
