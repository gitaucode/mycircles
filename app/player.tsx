import React, { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Backdrop, Button, goBack, IconButton, night, T } from '../components/ui';
import { openOut, PlayIcon } from '../components/Songs';
import { Night as Ink } from '../constants/theme';
import { art, seek, skip, toggle, useMusic, useMusicTime, wholeSong } from '../lib/music';
import { shareSong } from '../lib/pickSong';

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec) % 60).padStart(2, '0')}`;

function Bar() {
  const { at, long } = useMusicTime();
  const wide = useRef(1);
  return (
    <View style={{ gap: 2 }}>
      <Pressable accessibilityRole="adjustable" accessibilityLabel="Move through the clip" accessibilityValue={{ min: 0, max: Math.round(long), now: Math.round(at) }}
        onLayout={(e) => { wide.current = e.nativeEvent.layout.width; }} onPress={(e) => seek(((e.nativeEvent as any).offsetX ?? e.nativeEvent.locationX) / wide.current)} style={{ height: 30, justifyContent: 'center' }}>
        <View pointerEvents="none" style={s.track}><View style={[s.fill, { width: `${Math.min(100, (at / long) * 100)}%` }]} /></View>
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T as="small" color={Ink.soft}>{clock(at)}</T><T as="small" color={Ink.soft}>{clock(long)}</T>
      </View>
    </View>
  );
}

function PlayerScreen() {
  const { song, queue, playing, failed } = useMusic();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const grow = useRef(new Animated.Value(playing ? 1 : 0.88)).current;
  useEffect(() => { Animated.spring(grow, { toValue: playing ? 1 : 0.88, useNativeDriver: false, friction: 7, tension: 60 }).start(); }, [grow, playing]);
  useEffect(() => { if (!song) goBack(); }, [song]);
  if (!song) return <View style={{ flex: 1, backgroundColor: Ink.white }} />;
  const size = Math.min(width - 56, height * 0.43, 400), many = queue.length > 1, out = wholeSong(song);
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={{ coverUri: art(song, 400) }} dim={0.3} />
      <View style={{ flex: 1, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 14, paddingHorizontal: 24, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: -10 }}>
          <IconButton icon="chevron-down" label="Close the player" size={28} onPress={goBack} />
          <IconButton icon="paper-plane-outline" label="Send this song" size={23} onPress={() => shareSong(song)} />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[s.cover, { width: size, height: size, transform: [{ scale: grow }] }]}>
            {song.thumb ? <Image source={{ uri: art(song, 800) }} accessibilityLabel={`Cover of ${song.title}`} style={{ width: '100%', height: '100%', borderRadius: 26 }} /> : <Ionicons name="musical-notes" size={70} color={Ink.text} />}
          </Animated.View>
        </View>
        <View style={{ gap: 14 }}>
          <View style={{ gap: 2 }}>
            <T as="title" numberOfLines={2} style={{ fontSize: 28, lineHeight: 32 }}>{song.title}</T>
            <T color={Ink.soft} numberOfLines={1} style={{ fontSize: 18, lineHeight: 24 }}>{failed ? 'This clip will not play right now' : song.by}</T>
          </View>
          <Bar />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 26 }}>
            <IconButton icon="play-skip-back" label={many ? 'Song before' : 'Start again'} size={27} onPress={() => skip(-1)} />
            <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} onPress={toggle} style={({ pressed }) => [s.play, pressed && { opacity: 0.85 }]}><PlayIcon on size={33} color="#15131A" /></Pressable>
            <IconButton icon="play-skip-forward" label="Next song" size={27} disabled={!many || queue[queue.length - 1].url === song.url} onPress={() => skip(1)} />
          </View>
          <View style={{ gap: 10, paddingTop: 4 }}>
            <Button label="Listen on Apple Music" icon="logo-apple" onPress={() => openOut(out.apple)} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Spotify" kind="glass" icon="search" onPress={() => openOut(out.spotify)} style={{ flex: 1 }} />
              <Button label="YouTube" kind="glass" icon="logo-youtube" onPress={() => openOut(out.youtube)} style={{ flex: 1 }} />
            </View>
            <T as="small" color={Ink.soft} style={{ textAlign: 'center', fontSize: 13 }}>30 second clip, provided courtesy of iTunes</T>
          </View>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  cover: { borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 30, shadowOffset: { width: 0, height: 16 }, elevation: 18 },
  track: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)', overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3, backgroundColor: Ink.text },
  play: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});

export default night(PlayerScreen);
