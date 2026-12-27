import { SongCard, SongTile } from './Songs';
import { hasClip } from '../lib/music';
import React, { useEffect, useId, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { glass, IconButton, T } from './ui';
import Player, { playsHere, showsWhole } from './Player';
import { Ink } from '../constants/theme';
import { getLink, LinkInfo } from '../data/api';

const NAME = { tiktok: 'TikTok', spotify: 'Spotify', apple: 'Apple Music', youtube: 'YouTube' };
const ICON = { tiktok: 'logo-tiktok', spotify: 'musical-notes', apple: 'logo-apple', youtube: 'logo-youtube' } as const;
const LINK = /https?:\/\/[^\s<>"']+/i;
const OURS = /^https:\/\/((www\.|m\.|vm\.|vt\.)?tiktok\.com|open\.spotify\.com|spotify\.link|(www\.|m\.|music\.)?youtube\.com|youtu\.be|music\.apple\.com)\//i;

export const trimLink = (link: string) => link.replace(/[.,!?;:)\]]+$/, '');
export function playableLink(text?: string): string | undefined {
  const link = text?.match(LINK)?.[0];
  return link && OURS.test(link) ? trimLink(link) : undefined;
}
export const openLink = (url: string) => { Linking.openURL(url).catch(() => {}); };

// One thing plays at a time: starting another closes the last.
let playing: string | null = null;
const listeners = new Set<() => void>();
function usePlaying(): [boolean, (on: boolean) => void] {
  const id = useId();
  const [on, setOn] = useState(false);
  useEffect(() => {
    const hear = () => setOn(playing === id);
    listeners.add(hear);
    return () => { listeners.delete(hear); if (playing === id) playing = null; };
  }, [id]);
  return [on, (next) => { playing = next ? id : null; listeners.forEach((hear) => hear()); }];
}

// A small version that loads nothing until someone taps play. Used in lists of songs, and to save data.
function Playable({ link, onHold, row, note }: { link: LinkInfo; onHold?: () => void; row?: boolean; note?: string }) {
  const [on, play] = usePlaying();
  const video = link.shape === 'tall' || link.shape === 'wide';
  const press = () => (playsHere ? play(true) : openLink(link.url));
  const under = note ?? [link.by && !link.title.includes(link.by) ? link.by : null, NAME[link.service]].filter(Boolean).join(', ');
  if (on) {
    return (
      <View style={{ gap: 4 }}>
        <Player link={link} />
        <View style={s.under}>
          <T as="small" color={Ink.soft} numberOfLines={1} style={{ flex: 1 }}>{note ?? link.title}</T>
          <IconButton icon="open-outline" label={`Open in ${NAME[link.service]}`} size={19} onPress={() => openLink(link.url)} />
          <IconButton icon="close" label="Close player" size={20} onPress={() => play(false)} />
        </View>
      </View>
    );
  }
  const big = video && !row;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Play ${link.title}`} onPress={press} onLongPress={onHold} style={({ pressed }) => [!big && s.row, pressed && { opacity: 0.8 }]}>
      <View style={big ? [s.poster, { aspectRatio: link.thumb ? 16 / 9 : 1.9 }] : s.art}>
        {link.thumb ? <Image source={{ uri: link.thumb }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Ionicons name={ICON[link.service]} size={big ? 24 : 22} color={Ink.text} style={big && { position: 'absolute', top: 12, left: 12 }} />}
        {(big || link.thumb) && <View style={big ? s.bigPlay : s.play}><Ionicons name="play" size={big ? 24 : 15} color={Ink.white} style={{ marginLeft: 2 }} /></View>}
      </View>
      <View style={[{ gap: 1 }, big ? { paddingHorizontal: 6, paddingTop: 9, paddingBottom: 5 } : { flex: 1 }]}>
        <T as="label" numberOfLines={big ? 2 : 1}>{link.title}</T>
        <T as="small" color={Ink.soft} numberOfLines={1}>{under}</T>
      </View>
    </Pressable>
  );
}

export function SongRow({ link, note, queue }: { link: LinkInfo; note: string; queue?: LinkInfo[] }) {
  return hasClip(link) ? <SongTile song={link} note={note} queue={queue} /> : <Playable link={link} note={note} row />;
}

// The real thing, straight away: videos play on mute while they are on screen, songs wait for a tap.
function Whole({ link, onHold, flush }: { link: LinkInfo; onHold?: () => void; flush?: boolean }) {
  // On the feed a video runs edge to edge, a little shorter than full height so the next post peeks in.
  if (flush && link.shape === 'tall') return <View style={{ width: '100%', aspectRatio: 0.72 }}><Player link={link} auto fill /></View>;
  if (flush) return <View style={link.shape === 'wide' ? null : { paddingHorizontal: 16 }}><Player link={link} auto /></View>;
  return (
    <View>
      <Player link={link} auto />
      <View style={s.under}>
        <Pressable accessibilityRole="link" onPress={() => openLink(link.url)} onLongPress={onHold} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
          <T as="small" color={Ink.soft} numberOfLines={1}>Open in {NAME[link.service]}</T>
        </Pressable>
        {onHold && <IconButton icon="ellipsis-horizontal" label="Reply or react" size={20} color={Ink.soft} onPress={onHold} />}
      </View>
    </View>
  );
}

// A shared TikTok or song in the chat.
export default function LinkCard({ url, onHold, known, wide }: { url: string; onHold?: () => void; known?: LinkInfo; wide?: boolean }) {
  const [link, setLink] = useState<LinkInfo | null>(known ?? null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (known) { setLink(known); return; }
    let here = true;
    setLink(null); setFailed(false);
    getLink(url).then((found) => here && setLink(found)).catch(() => here && setFailed(true));
    return () => { here = false; };
  }, [url, known?.url]);
  if (link && hasClip(link)) return wide ? <View style={{ paddingHorizontal: 16 }}><SongCard song={link} wide /></View> : <SongCard song={link} onHold={onHold} />;
  return (
    <View style={wide ? (link && showsWhole ? null : { paddingHorizontal: 16 }) : [s.card, glass]}>
      {link ? (showsWhole ? <Whole link={link} onHold={onHold} flush={wide} /> : <Playable link={link} onHold={onHold} />) : (
        <Pressable accessibilityRole="link" onPress={() => openLink(url)} onLongPress={onHold} style={s.row}>
          <View style={s.art}><Ionicons name="link" size={22} color={Ink.text} /></View>
          <View style={{ flex: 1 }}>
            <T as="label" numberOfLines={1}>{failed ? 'Open the link' : 'Loading…'}</T>
            <T as="small" color={Ink.soft} numberOfLines={1}>{url.replace(/^https:\/\//, '')}</T>
          </View>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { width: 284, maxWidth: '100%', borderRadius: 22, padding: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  art: { width: 52, height: 52, borderRadius: 14, overflow: 'hidden', backgroundColor: Ink.wash, alignItems: 'center', justifyContent: 'center' },
  poster: { width: '100%', borderRadius: 14, overflow: 'hidden', backgroundColor: Ink.wash, alignItems: 'center', justifyContent: 'center' },
  play: { width: 28, height: 28, borderRadius: 14, backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
  bigPlay: { position: 'absolute', width: 54, height: 54, borderRadius: 27, backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
  under: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6 },
});
