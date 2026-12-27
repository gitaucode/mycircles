import React, { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { T } from './ui';
import { Font, Ink } from '../constants/theme';
import { Sign, signName, SKY } from '../constants/sky';

export const GOLD = Ink.gold;

// A sign as its own stars: little circles, joined up.
export default function Stars({ sign, width = 96, color = GOLD }: { sign: Sign; width?: number; color?: string }) {
  const { stars, lines } = SKY[sign], small = width < 40 ? 1.5 : 1; // heavier when tiny, or it disappears
  return (
    <Svg width={width} height={(width * 64) / 96} viewBox="0 0 96 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {lines.map((points) => <Polyline key={points} points={points} fill="none" stroke={color} strokeOpacity={0.5} strokeWidth={1.6 * small} strokeLinejoin="round" />)}
      {stars.map(([x, y], i) => <Circle key={i} cx={x} cy={y} r={(i ? 2.6 : 4.4) * small} fill={color} />)}
    </Svg>
  );
}

export function SignChip({ sign }: { sign: Sign }) {
  return <View style={s.chip}><Stars sign={sign} width={26} /><T color={GOLD} style={{ fontSize: 15, lineHeight: 19, fontFamily: Font.medium }}>{signName(sign)}</T></View>;
}

// One line for the day, under its stars. Used on profiles, on the circle page and in the chat.
export function StarCard({ sign, title, note, line, children, style }: { sign: Sign; title: string; note?: string; line: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.card, style]}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{title}</T>
          {note ? <T as="small" color={Ink.muted} numberOfLines={1}>{note}</T> : null}
        </View>
        <Stars sign={sign} width={84} />
      </View>
      <T style={{ fontSize: 20, lineHeight: 27, fontFamily: Font.medium }}>{line}</T>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, borderRadius: 16, paddingLeft: 9, paddingRight: 13, backgroundColor: Ink.goldBack },
  card: { borderRadius: 28, padding: 20, gap: 12, backgroundColor: Ink.raised },
});
