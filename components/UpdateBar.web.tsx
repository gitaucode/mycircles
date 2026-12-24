import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T } from './ui';
import { Ink } from '../constants/theme';

const SCRIPT = /\/_expo\/static\/js\/web\/index-[a-z0-9]+\.js/;
const running = () => [...document.scripts].map((el) => el.src.match(SCRIPT)?.[0]).find(Boolean);

// An open tab keeps running the version it started with. This notices a newer one and offers it,
// rather than reloading by itself, so nobody loses a half-written message.
export default function UpdateBar() {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const mine = running();
    if (!mine) return; // development
    let last = 0;
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 20_000) return;
      last = Date.now();
      try {
        const latest = (await (await fetch('/', { cache: 'no-store' })).text()).match(SCRIPT)?.[0];
        if (latest && latest !== mine) setReady(true);
      } catch { /* offline: try again later */ }
    };
    check();
    const timer = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, []);
  if (!ready) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => window.location.reload()} style={[s.bar, { top: insets.top + 10 }]}>
      <Ionicons name="refresh" size={18} color={Ink.white} />
      <T as="label" color={Ink.white}>New version ready. Tap to update</T>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: { position: 'absolute', alignSelf: 'center', zIndex: 50, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 46, paddingHorizontal: 20, borderRadius: 23, backgroundColor: Ink.text, boxShadow: '0 6px 24px rgba(0,0,0,0.4)' } as any,
});
