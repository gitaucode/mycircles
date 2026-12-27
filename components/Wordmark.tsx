import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';
import { Font, Night as Ink } from '../constants/theme';

// Only ever on the dark welcome screen. The name, with its two o's as friends sharing a smile.
export default function Wordmark({ size = 34 }: { size?: number }) {
  const letters = { fontFamily: Font.strong, fontSize: size, lineHeight: size * 1.2, letterSpacing: -size * 0.05, color: Ink.text, includeFontPadding: false } as const;
  const high = size * 0.74;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Choomi" style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text allowFontScaling={false} style={letters}>ch</Text>
      <Svg width={high * 172 / 104} height={high} viewBox="0 0 172 104" style={{ marginLeft: size * 0.06, marginRight: size * 0.04, marginTop: size * 0.03 }}>
        <Circle cx={52} cy={52} r={50} fill="#FF86B0" /><Circle cx={120} cy={52} r={50} fill="#FFC24B" />
        <G fill="#15131A"><Ellipse cx={58} cy={42} rx={7} ry={9.5} /><Ellipse cx={114} cy={42} rx={7} ry={9.5} /></G>
        <Path d="M60 64q26 24 52 0" fill="none" stroke="#15131A" strokeWidth={8} strokeLinecap="round" />
      </Svg>
      <Text allowFontScaling={false} style={letters}>mi</Text>
    </View>
  );
}
