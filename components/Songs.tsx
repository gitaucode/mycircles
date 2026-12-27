import React from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { glass, IconButton, OnPhoto, T, useInk } from './ui';
import { Ink, Night } from '../constants/theme';
import { LinkInfo } from '../data/api';
import { art, play, stop, toggle, useMusic, useMusicTime } from '../lib/music';

export const openOut = (url: string) => { Linking.openURL(url).catch(() => {}); };

// How far into the clip we are, drawn around the play button.
function Progress({ size, color, wide = 2.5 }: { size: number; color: string; wide?: number }) {
  const { at, long } = useMusicTime();
  const r = (size - wide) / 2, around = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeOpacity={0.28} strokeWidth={wide} fill="none" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={wide} fill="none" strokeLinecap="round" strokeDasharray={`${around} ${around}`} strokeDashoffset={around * (1 - Math.min(1, at / long))} />
    </Svg>
  );
}
export function PlayIcon({ on, size, color }: { on: boolean; size: number; color: string }) {
  const { playing, loading, failed } = useMusic();
  if (on && loading) return <ActivityIndicator color={color} size="small" />;
  return <Ionicons name={on && failed ? 'refresh' : on && playing ? 'pause' : 'play'} size={size} color={color} style={on && (playing || failed) ? null : { marginLeft: size * 0.12 }} />;
}
const say = (song: LinkInfo, on: boolean, playing: boolean) => `${on && playing ? 'Pause' : 'Play'} ${song.title}${song.by ? ` by ${song.by}` : ''}`;

// A song in a list. Tap it to hear it.
export function SongTile({ song, note, queue, right, onHold }: { song: LinkInfo; note?: string; queue?: LinkInfo[]; right?: React.ReactNode; onHold?: () => void }) {
  const ink = useInk();
  const { song: now, playing, failed } = useMusic();
  const on = now?.url === song.url;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={say(song, on, playing)} onPress={() => (on ? toggle() : play(song, queue))} onLongPress={onHold} style={({ pressed }) => [s.tile, pressed && { opacity: 0.75 }]}>
        <View style={s.art}>
          {song.thumb && <Image source={{ uri: art(song, 200) }} style={StyleSheet.absoluteFill} />}
          {on && <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,8,14,0.5)' }]} />}
          {on && <View style={s.middle}><Progress size={38} color="#FFFFFF" /><PlayIcon on size={17} color="#FFFFFF" /></View>}
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <T as="label" numberOfLines={1} color={on ? ink.hot : ink.text}>{song.title}</T>
          <T as="small" color={ink.soft} numberOfLines={1}>{on && failed ? 'No clip for this one right now' : note ?? song.by ?? 'Song'}</T>
        </View>
      </Pressable>
      {right}
    </View>
  );
}

// A song someone shared, in the chat or on the feed. It takes its colours from the cover.
export function SongCard({ song, wide, onHold, extra }: { song: LinkInfo; wide?: boolean; onHold?: () => void; extra?: React.ReactNode }) {
  const { song: now, playing, failed } = useMusic();
  const on = now?.url === song.url, cover = wide ? 104 : 84;
  const open = () => { if (!on) play(song); router.push('/player'); };
  return (
    <OnPhoto>
      <View style={[s.card, { width: wide ? '100%' : 292 }]}>
        {song.thumb && <Image source={{ uri: art(song, 200) }} blurRadius={24} style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.6 }] }]} />}
        <LinearGradient colors={['rgba(12,10,16,0.32)', 'rgba(12,10,16,0.66)']} style={StyleSheet.absoluteFill} />
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${song.title} in the player`} onPress={open} onLongPress={onHold} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, paddingRight: 72 }}>
          <View style={[s.cover, { width: cover, height: cover }]}>{song.thumb ? <Image source={{ uri: art(song, 400) }} style={StyleSheet.absoluteFill} /> : <Ionicons name="musical-notes" size={30} color={Night.text} />}</View>
          <View style={{ flex: 1, gap: 2 }}>
            <T as="heading" numberOfLines={2} style={{ fontSize: wide ? 20 : 18, lineHeight: wide ? 24 : 22 }}>{song.title}</T>
            <T numberOfLines={1} color="rgba(255,255,255,0.82)" style={{ fontSize: 15, lineHeight: 20 }}>{on && failed ? 'No clip right now' : song.by ?? 'Song'}</T>
          </View>
        </Pressable>
        <View pointerEvents="box-none" style={s.side}>
          <Pressable accessibilityRole="button" accessibilityLabel={say(song, on, playing)} onPress={() => (on ? toggle() : play(song))} style={({ pressed }) => [s.round, pressed && { opacity: 0.8 }]}>
            {on && <Progress size={48} color="#15131A" wide={3} />}
            <PlayIcon on={on} size={21} color="#15131A" />
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Pressable accessibilityRole="link" onPress={() => openOut(song.url)} onLongPress={onHold} style={[s.foot, { flex: 1 }]}>
            <Ionicons name="logo-apple" size={14} color="#FFFFFF" />
            <T as="small" color="rgba(255,255,255,0.88)" style={{ fontSize: 13 }}>Listen on Apple Music</T>
          </Pressable>
          {extra}
        </View>
      </View>
    </OnPhoto>
  );
}

// The song on a story: tap it to turn it off and on.
export function SongChip({ song, onRemove }: { song: LinkInfo; onRemove?: () => void }) {
  const { song: now, playing } = useMusic();
  const on = now?.url === song.url;
  return (
    <OnPhoto>
      <View style={s.chip}>
        <Pressable accessibilityRole="button" accessibilityLabel={say(song, on, playing)} onPress={() => (on ? toggle() : play(song))} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 }}>
          <View style={[s.tiny, { width: 34, height: 34, borderRadius: 9 }]}>{song.thumb && <Image source={{ uri: art(song, 200) }} style={StyleSheet.absoluteFill} />}</View>
          <View style={{ flexShrink: 1 }}>
            <T as="label" numberOfLines={1} style={{ fontSize: 14, lineHeight: 17 }}>{song.title}</T>
            <T as="small" numberOfLines={1} color="rgba(255,255,255,0.8)" style={{ fontSize: 12, lineHeight: 15 }}>{song.by}</T>
          </View>
          <PlayIcon on={on} size={17} color="#FFFFFF" />
        </Pressable>
        {onRemove ? <IconButton icon="close" label="Take the song off" size={18} onPress={onRemove} />
          : <IconButton icon="logo-apple" label="Listen on Apple Music" size={17} onPress={() => openOut(song.url)} />}
      </View>
    </OnPhoto>
  );
}

// What is on, kept within reach while you scroll.
export function MiniPlayer({ style }: { style?: StyleProp<ViewStyle> }) {
  const { song, playing } = useMusic();
  const { at, long } = useMusicTime();
  if (!song) return null;
  return (
    <View style={[s.mini, glass, { backgroundColor: Ink.raised }, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open the player, ${song.title}`} onPress={() => router.push('/player')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <View style={s.tiny}>{song.thumb && <Image source={{ uri: art(song, 200) }} style={StyleSheet.absoluteFill} />}</View>
        <View style={{ flex: 1 }}>
          <T as="label" numberOfLines={1} style={{ fontSize: 15, lineHeight: 19 }}>{song.title}</T>
          <T as="small" color={Ink.soft} numberOfLines={1} style={{ fontSize: 13, lineHeight: 17 }}>{song.by}</T>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={toggle} style={s.tap}><PlayIcon on size={22} color={Ink.text} /></Pressable>
      <IconButton icon="close" label="Stop the music" size={21} color={Ink.soft} onPress={stop} />
      <View style={s.line}><View style={{ height: 2.5, borderRadius: 2, width: `${Math.min(100, (at / long) * 100)}%`, backgroundColor: Ink.accent }} /></View>
    </View>
  );
}

const s = StyleSheet.create({
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  art: { width: 54, height: 54, borderRadius: 12, overflow: 'hidden', backgroundColor: Ink.wash },
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  card: { maxWidth: '100%', borderRadius: 24, overflow: 'hidden', backgroundColor: '#2B2733' },
  cover: { borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  side: { position: 'absolute', right: 12, top: 0, bottom: 38, justifyContent: 'center' },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, paddingBottom: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', height: 46, borderRadius: 15, paddingLeft: 6, backgroundColor: 'rgba(12,10,16,0.55)' },
  mini: { flexDirection: 'row', alignItems: 'center', height: 60, borderRadius: 20, paddingLeft: 9, paddingRight: 4, overflow: 'hidden' },
  tiny: { width: 42, height: 42, borderRadius: 11, overflow: 'hidden', backgroundColor: Ink.wash },
  tap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
