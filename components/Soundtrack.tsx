import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Field, IconButton, T } from './ui';
import { SongRow } from './LinkCard';
import { Ink } from '../constants/theme';
import { removePlanSong, setPlanSong, Song } from '../data/api';

// One song from each person going. `asking` opens the box, right after someone taps Going.
export default function Soundtrack({ planId, songs, me, canAdd, asking, onAsk, onChange }: {
  planId: string; songs: Song[]; me?: string; canAdd?: boolean; asking?: boolean; onAsk?: (open: boolean) => void; onChange?: () => Promise<unknown>;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = songs.find((song) => song.userId === me);
  if (!songs.length && !canAdd) return null;

  async function save() {
    const link = url.match(/https?:\/\/\S+/)?.[0]; // share buttons often add words around the link
    if (!link) { setError('Paste a link that starts with https://'); return; }
    setBusy(true); setError('');
    try { await setPlanSong(planId, link); setUrl(''); onAsk?.(false); await onChange?.(); }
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
          <View style={{ flex: 1 }}><SongRow link={song} note={song.userId === me ? 'Your pick' : `${song.from.split(' ')[0]}'s pick`} /></View>
          {canAdd && song.userId === me && <IconButton icon="close" label="Remove your song" size={19} color={Ink.soft} disabled={busy} onPress={remove} />}
        </View>
      ))}
      {canAdd && (asking ? (
        <View style={{ gap: 10 }}>
          <Field label={mine ? 'Change your song' : 'What should we play?'} hint="In Spotify, Apple Music or YouTube, tap Share, then Copy link." error={error} value={url} autoFocus
            onChangeText={(next) => { setUrl(next); setError(''); }} placeholder="Paste the link here" autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={600} onSubmitEditing={save} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Not now" kind="glass" onPress={() => { setError(''); onAsk?.(false); }} style={{ flex: 1 }} />
            <Button label="Add song" busy={busy} disabled={!url.trim()} onPress={save} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <>
          <Pressable accessibilityRole="button" onPress={() => onAsk?.(true)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <T as="label">{mine ? 'Change your song' : '+ Add your song'}</T>
          </Pressable>
          {error ? <T as="small" color={Ink.danger}>{error}</T> : null}
        </>
      ))}
    </View>
  );
}
