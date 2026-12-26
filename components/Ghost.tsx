import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { T } from './ui';
import { Font, Ink } from '../constants/theme';
import { left } from '../lib/ago';

const BODY = 'M4.6 10.3a7.4 7.4 0 0 1 14.8 0v9.6c0 1-1.1 1.500-1.900.9l-1.500-1.200-2 1.700a1.400 1.400 0 0 1-1.800 0l-.2-.2-.2.2a1.400 1.400 0 0 1-1.800 0l-2-1.700-1.500 1.200c-.8.6-1.900.1-1.900-.9z';
export default function Ghost({ size = 24, color = Ink.text, filled, eyes = Ink.white }: { size?: number; color?: string; filled?: boolean; eyes?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={BODY} fill={filled ? color : 'none'} stroke={color} strokeWidth={filled ? 0 : 1.7} strokeLinejoin="round" />
      <Circle cx={9.5} cy={10.4} r={1.35} fill={filled ? eyes : color} /><Circle cx={14.5} cy={10.4} r={1.35} fill={filled ? eyes : color} />
    </Svg>
  );
}
// On a post that will go away: the ghost, and how long is left.
export function GhostMark({ until }: { until: string }) {
  const words = left(until);
  return (
    <View accessible accessibilityLabel={`Ghost post, ${words}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingLeft: 8, paddingRight: 11, borderRadius: 15, backgroundColor: '#25232B' }}>
      <Ghost size={18} filled eyes="#25232B" /><T as="small" style={{ fontSize: 13, lineHeight: 17, fontFamily: Font.medium }}>{words}</T>
    </View>
  );
}
