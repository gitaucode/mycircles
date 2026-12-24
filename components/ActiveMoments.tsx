import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Cover, glass, T } from './ui';
import { Ink } from '../constants/theme';
import { ActiveMoment, getActiveMoments } from '../data/api';

// Cameras that are open right now, and photos that just came out.
export default function ActiveMoments() {
  const [list, setList] = useState<ActiveMoment[]>([]);
  useFocusEffect(useCallback(() => {
    const load = () => { getActiveMoments().then(setList).catch(() => {}); };
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []));
  if (list.length === 0) return null;
  return (
    <View style={{ gap: 8, paddingHorizontal: 16 }}>
      {list.slice(0, 3).map((m) => {
        const out = m.phase === 'revealed';
        return (
          <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`${m.title}, ${out ? 'photos are out' : 'camera is open'}`} onPress={() => router.push(`/moment/${m.id}`)}
            style={({ pressed }) => [s.card, glass, pressed && { opacity: 0.8 }]}>
            <View style={s.thumb}>
              {out && m.coverUri ? <Cover circle={{ coverUri: m.coverUri }} /> : null}
              <Ionicons name={out ? 'play' : 'camera'} size={22} color={out ? Ink.text : Ink.white} />
            </View>
            <View style={{ flex: 1 }}>
              <T as="label" numberOfLines={1}>{m.title}</T>
              <T as="small" color={Ink.soft} numberOfLines={1}>{out ? 'Photos are out' : 'Camera is open'}, {m.photoCount} {out ? 'to see' : 'sealed so far'}</T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Ink.soft} />
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 28, padding: 10, paddingRight: 16 },
  thumb: { width: 52, height: 52, borderRadius: 20, overflow: 'hidden', backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
});
