import React, { useEffect } from 'react';
import { AppState, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';
import { Ionicons } from '@expo/vector-icons';
import { T } from './ui';
import { Ink } from '../constants/theme';

// New designs and fixes download quietly. This offers them now; otherwise they arrive the next time the app opens.
export default function UpdateBar() {
  const insets = useSafeAreaInsets();
  const { isUpdatePending } = Updates.useUpdates();
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let last = 0;
    const check = async () => {
      if (Date.now() - last < 60_000) return;
      last = Date.now();
      try { if ((await Updates.checkForUpdateAsync()).isAvailable) await Updates.fetchUpdateAsync(); } catch { /* offline: next time */ }
    };
    const back = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => back.remove();
  }, []);
  if (!isUpdatePending) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => { Updates.reloadAsync().catch(() => {}); }} style={[s.bar, { top: insets.top + 10 }]}>
      <Ionicons name="refresh" size={18} color={Ink.white} />
      <T as="label" color={Ink.white}>New version ready. Tap to update</T>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: { position: 'absolute', alignSelf: 'center', zIndex: 50, elevation: 8, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 46, paddingHorizontal: 20, borderRadius: 23, backgroundColor: Ink.text },
});
