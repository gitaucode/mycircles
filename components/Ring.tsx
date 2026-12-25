import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, ImageSourcePropType, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ink } from '../constants/theme';

// A story ring that closes as you get further. `at` goes from 0 to 1.
export default function Ring({ at, size = 112, children }: { at: number; size?: number; children?: ReactNode }) {
  const [shown, setShown] = useState(() => last);
  const from = useRef(last);
  useEffect(() => {
    let frame = 0, live = true;
    const start = from.current, began = Date.now();
    last = at;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      const tick = () => {
        if (!live) return;
        const t = still ? 1 : Math.min(1, (Date.now() - began) / 600), eased = 1 - (1 - t) ** 3;
        from.current = start + (at - start) * eased;
        setShown(from.current);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      tick();
    });
    return () => { live = false; cancelAnimationFrame(frame); };
  }, [at]);
  const wide = Math.max(4, size * 0.045), r = (size - wide) / 2, around = 2 * Math.PI * r;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Setting up" accessibilityValue={{ min: 0, max: 100, now: Math.round(at * 100) }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={Ink.wash} strokeWidth={wide} fill="none" />
        {shown > 0.005 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={Ink.accent} strokeWidth={wide} strokeLinecap="round" fill="none"
          strokeDasharray={`${around} ${around}`} strokeDashoffset={around * (1 - Math.min(1, shown))} />}
      </Svg>
      {children}
    </View>
  );
}
// Screens hand the ring on to each other, so it carries on from where it was.
let last = 0;
export const resetRing = () => { last = 0; };

export function RoundPhoto({ source, size }: { source: ImageSourcePropType; size: number }) {
  return <Image source={source} style={{ width: size, height: size, borderRadius: size / 2 }} />;
}
