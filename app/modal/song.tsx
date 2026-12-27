import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CirclePicks, { startPicks } from '../../components/CirclePicks';
import { SongCard, SongTile } from '../../components/Songs';
import { playableLink, SongRow } from '../../components/LinkCard';
import { Button, goBack, IconButton, Sheet, T } from '../../components/ui';
import { Font, Ink } from '../../constants/theme';
import { getLink, LinkInfo, postMessage } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { hasClip, isOn, popularSongs, searchSongs, stop } from '../../lib/music';
import { currentPick, takeGiven } from '../../lib/pickSong';
import { useToast } from '../../providers/ToastProvider';

// Find a song, hear it, share it. A pasted link works in the same box.
export default function SongSearch() {
  const [job] = useState(currentPick);
  const [chosen, setChosen] = useState<LinkInfo | null>(takeGiven);
  const [came] = useState(Boolean(chosen)); // from the player, where it should keep playing
  const { circles } = useCircles();
  const toast = useToast();
  const [words, setWords] = useState('');
  const [found, setFound] = useState<LinkInfo[] | null>(null);
  const [popular, setPopular] = useState<LinkInfo[] | null>(null);
  const [problem, setProblem] = useState('');
  const [again, setAgain] = useState(0);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const heard = useRef<LinkInfo[]>([]);
  heard.current = [...(found ?? []), ...(popular ?? [])];
  const to = picked ?? startPicks(undefined, circles), typed = words.trim();

  // Leaving without an answer still answers, and a clip you were trying out stops with the page.
  useEffect(() => () => { job?.finish(null); if (!came && heard.current.some(isOn)) stop(); }, [job, came]);
  useEffect(() => { popularSongs().then(setPopular).catch(() => setPopular([])); }, []);
  useEffect(() => {
    setProblem('');
    if (!typed) { setFound(null); return; }
    const gone = new AbortController();
    const link = playableLink(typed);
    const wait = setTimeout(async () => {
      try {
        if (link) {
          const info = await getLink(link).catch(() => null);
          if (gone.signal.aborted) return;
          setFound(info?.isSong ? [info] : []);
          if (!info?.isSong) setProblem('That link is not a song we can play. Try searching for it.');
        } else {
          const songs = await searchSongs(typed, gone.signal);
          if (!gone.signal.aborted) setFound(songs);
        }
      } catch { if (!gone.signal.aborted) { setFound([]); setProblem('Music search is not answering. Check your internet, or try again in a minute.'); } }
    }, link ? 0 : 450);
    return () => { gone.abort(); clearTimeout(wait); };
  }, [typed, again]);

  const pick = useCallback((song: LinkInfo) => {
    if (job) { job.finish(song); goBack(); } else setChosen(song);
  }, [job]);
  async function share() {
    setBusy(true);
    try {
      await getLink(chosen!.url).catch(() => null); // so it shows as a song for everyone straight away
      for (const id of to) await postMessage(id, { type: 'text', text: chosen!.url });
      toast.show(to.length === 1 ? `Sent to ${circles.find((c) => c.id === to[0])?.name}` : `Sent to ${to.length} circles`, 'success');
      goBack();
    } catch (e: any) { toast.show(e?.message ?? 'Not sent. Try again.', 'error'); }
    finally { setBusy(false); }
  }

  if (chosen) {
    return (
      <Sheet title="Send this song" close={came ? 'close' : 'chevron-back'} onClose={came ? undefined : () => setChosen(null)} footer={<Button label="Send" busy={busy} disabled={!to.length} onPress={share} />}>
        {hasClip(chosen) ? <SongCard song={chosen} wide /> : <SongRow link={chosen} note={chosen.by ?? 'Song'} />}
        <CirclePicks picked={to} onChange={setPicked} which />
        <T as="small" color={Ink.soft}>It goes in the chat, and joins the circle's playlist.</T>
      </Sheet>
    );
  }
  const list = found ?? popular, action = job?.action ?? 'Send';
  return (
    <Sheet title="Find a song">
      <View style={s.box}>
        <Ionicons name="search" size={20} color={Ink.soft} />
        <TextInput accessibilityLabel="Song or artist" value={words} onChangeText={setWords} autoFocus autoCorrect={false} returnKeyType="search" maxLength={600} placeholder="Song or artist" placeholderTextColor={Ink.soft}
          cursorColor={Ink.accent} selectionColor="#FF5A3C66" style={s.input} />
        {words ? <IconButton icon="close-circle" label="Clear" size={20} color={Ink.soft} onPress={() => setWords('')} /> : null}
      </View>
      <View style={{ gap: 8 }}>
        {!typed && Boolean(popular?.length) && <T as="heading">Popular right now</T>}
        {!list && <ActivityIndicator color={Ink.text} style={{ margin: 30 }} />}
        {list?.map((song) => {
          const send = (
            <Pressable accessibilityRole="button" accessibilityLabel={`${action} ${song.title}${song.by ? ` by ${song.by}` : ''}`} onPress={() => pick(song)} style={({ pressed }) => [s.send, pressed && { opacity: 0.7 }]}>
              <T as="label" color={Ink.white} style={{ fontSize: 15 }}>{action}</T>
            </Pressable>
          );
          return hasClip(song) ? <SongTile key={song.url} song={song} right={send} /> : <View key={song.url} style={{ gap: 10 }}><SongRow link={song} note={song.by ?? 'Song'} />{send}</View>;
        })}
        {problem ? <View style={{ gap: 12, paddingVertical: 20, alignItems: 'center' }}><T color={Ink.soft} style={{ textAlign: 'center' }}>{problem}</T>{!playableLink(typed) && <Button label="Try again" kind="quiet" onPress={() => setAgain((n) => n + 1)} />}</View>
          : found && !found.length ? <T color={Ink.soft} style={{ textAlign: 'center', padding: 24 }}>No song by that name. Check the spelling, or paste its link.</T> : null}
        {Boolean(list?.length) && <T as="small" color={Ink.soft} style={{ textAlign: 'center', paddingTop: 10, fontSize: 13 }}>Tap a song to hear it. Clips provided courtesy of iTunes.</T>}
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, borderRadius: 26, paddingLeft: 18, paddingRight: 5, backgroundColor: Ink.field },
  input: { flex: 1, height: 52, fontFamily: Font.regular, fontSize: 17, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null) },
  send: { minWidth: 62, height: 38, borderRadius: 19, paddingHorizontal: 15, backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
});
