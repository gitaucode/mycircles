import { hush, onHush } from '../lib/quiet';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { T } from './ui';

export const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export default function VoiceNote({ url, durationMs, color, track }: { url?: string; durationMs: number; color: string; track: string }) {
  // Nothing downloads until someone presses play.
  const player = useAudioPlayer(null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const loaded = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (status.didJustFinish) { player.pause(); player.seekTo(0).catch(() => {}); }
  }, [status.didJustFinish, player]);

  useEffect(() => onHush((who) => { if (who !== player) { try { player.pause(); } catch { /* already gone */ } } }), [player]);

  function toggle() {
    if (!url) return;
    try {
      if (status.playing) return player.pause();
      hush(player);
      if (!loaded.current) { player.replace({ uri: url }); loaded.current = true; }
      Promise.resolve(player.play() as unknown).catch(() => setFailed(true));
    } catch { setFailed(true); }
  }

  const total = durationMs || status.duration * 1000 || 1;
  const progress = Math.min(1, (status.currentTime * 1000) / total);
  return (
    <View style={s.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'} onPress={toggle} hitSlop={6} style={[s.play, { borderColor: color }]}>
        <Ionicons name={status.playing ? 'pause' : 'play'} size={18} color={color} />
      </Pressable>
      <View style={{ flex: 1, gap: 5 }}>
        <View style={[s.track, { backgroundColor: track }]}><View style={[s.fill, { width: `${progress * 100}%`, backgroundColor: color }]} /></View>
        <T as="small" color={color}>{failed ? "Can't play this here" : clock(status.playing ? status.currentTime * 1000 : durationMs)}</T>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, width: 210, paddingVertical: 4 },
  play: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', marginTop: 8 },
  fill: { height: 5, borderRadius: 3 },
});
