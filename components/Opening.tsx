import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import { Button, T } from './ui';
import { Ink } from '../constants/theme';
import { isLight } from '../lib/look';

const HIGH = 80, WIDE = HIGH * 172 / 104, FACE = '#15131A';

// The two friends from the logo. While they wait they drift apart, come back together, and smile when they meet.
function Friends({ moving }: { moving: boolean }) {
  const apart = useRef(new Animated.Value(0)).current; // 0 together, 1 apart
  useEffect(() => {
    if (!moving) { apart.setValue(0); return; }
    const to = (toValue: number, duration: number, easing: (n: number) => number) => Animated.timing(apart, { toValue, duration, easing, useNativeDriver: Platform.OS !== 'web' });
    const loop = Animated.loop(Animated.sequence([Animated.delay(260), to(1, 420, Easing.inOut(Easing.quad)), to(0, 520, Easing.out(Easing.back(2.2)))]));
    loop.start();
    return () => loop.stop();
  }, [apart, moving]);
  const slide = (by: number) => ({ transform: [{ translateX: apart.interpolate({ inputRange: [0, 1], outputRange: [0, by] }) }] });
  const layer = (style: object, children: React.ReactNode) => <Animated.View style={[StyleSheet.absoluteFill, style]}><Svg width={WIDE} height={HIGH} viewBox="0 0 172 104">{children}</Svg></Animated.View>;
  return (
    <View style={{ width: WIDE, height: HIGH }}>
      {layer(slide(-22), <Circle cx={52} cy={52} r={50} fill="#FF86B0" />)}
      {layer(slide(22), <><Circle cx={120} cy={52} r={50} fill="#FFC24B" /><Ellipse cx={114} cy={42} rx={7} ry={9.5} fill={FACE} /></>)}
      {layer(slide(-22), <Ellipse cx={58} cy={42} rx={7} ry={9.5} fill={FACE} />)}
      {layer({ opacity: apart.interpolate({ inputRange: [0, 0.35], outputRange: [1, 0], extrapolate: 'clamp' }) },
        <Path d="M60 64q26 24 52 0" fill="none" stroke={FACE} strokeWidth={8} strokeLinecap="round" />)}
    </View>
  );
}

// What the app opens on while it finds out who you are.
export default function Opening({ stuck, onRetry }: { stuck?: boolean; onRetry: () => Promise<void> }) {
  const [busy, setBusy] = useState(false), [still, setStill] = useState(false);
  const again = () => { setBusy(true); onRetry().finally(() => setBusy(false)); };
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setStill, () => {}); }, []);
  // Back online by itself, without a tap.
  useEffect(() => { if (!stuck) return; const timer = setInterval(() => { onRetry(); }, 8000); return () => clearInterval(timer); }, [stuck, onRetry]);
  const waiting = !stuck || busy;
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      <View accessible accessibilityRole="progressbar" accessibilityLabel={waiting ? 'Palday is loading' : 'Palday'} accessibilityState={{ busy: waiting }}>
        <Friends moving={waiting && !still} />
        {waiting && still && <ActivityIndicator color={Ink.text} style={{ position: 'absolute', top: HIGH + 28, alignSelf: 'center' }} />}
      </View>
      {stuck && (
        <View style={{ position: 'absolute', bottom: 56, left: 24, right: 24, alignItems: 'center', gap: 14 }}>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>We can’t reach Palday. Check your internet.</T>
          <Button label="Try again" busy={busy} onPress={again} style={{ alignSelf: 'stretch', maxWidth: 420 }} />
        </View>
      )}
    </View>
  );
}
