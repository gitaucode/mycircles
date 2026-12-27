import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { StatusBar } from 'expo-status-bar';
import { Button, T } from './ui';
import { Ink } from '../constants/theme';
import { isLight } from '../lib/look';

// What the app opens on while it finds out who you are: the two friends from the logo.
export default function Opening({ stuck, onRetry }: { stuck?: boolean; onRetry: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const again = () => { setBusy(true); onRetry().finally(() => setBusy(false)); };
  // Back online by itself, without a tap.
  useEffect(() => { if (!stuck) return; const timer = setInterval(() => { onRetry(); }, 8000); return () => clearInterval(timer); }, [stuck, onRetry]);
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <StatusBar style={isLight ? 'dark' : 'light'} />
      <View accessible accessibilityRole="image" accessibilityLabel="Choomi">
        <Svg width={132} height={80} viewBox="0 0 172 104">
          <Circle cx={52} cy={52} r={50} fill="#FF86B0" /><Circle cx={120} cy={52} r={50} fill="#FFC24B" />
          <G fill="#15131A"><Ellipse cx={58} cy={42} rx={7} ry={9.5} /><Ellipse cx={114} cy={42} rx={7} ry={9.5} /></G>
          <Path d="M60 64q26 24 52 0" fill="none" stroke="#15131A" strokeWidth={8} strokeLinecap="round" />
        </Svg>
      </View>
      {stuck && (
        <View style={{ position: 'absolute', bottom: 56, left: 24, right: 24, alignItems: 'center', gap: 14 }}>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>We can’t reach Choomi. Check your internet.</T>
          <Button label="Try again" busy={busy} onPress={again} style={{ alignSelf: 'stretch', maxWidth: 420 }} />
        </View>
      )}
    </View>
  );
}
