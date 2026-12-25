import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Cover, T } from './ui';
import { Ink } from '../constants/theme';
import { useCircles } from '../hooks/useCircles';

// Who sees it. Nothing is chosen for you unless you came from that circle or only have one.
export function startPicks(from: string | undefined, circles: { id: string }[]) {
  return from ? [from] : circles.length === 1 ? [circles[0].id] : [];
}
export default function CirclePicks({ picked, onChange, one, which }: { picked: string[]; onChange: (next: string[]) => void; one?: boolean; which?: boolean }) {
  const { circles } = useCircles();
  return (
    <View style={{ gap: 10 }}>
      <T as="label">{one ? 'Which circle?' : which ? 'Which ones?' : 'Who can see it?'}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {circles.map((circle) => {
          const on = picked.includes(circle.id);
          return (
            <Pressable key={circle.id} accessibilityRole={one ? 'radio' : 'checkbox'} accessibilityState={{ checked: on }} accessibilityLabel={circle.name}
              onPress={() => onChange(one ? [circle.id] : on ? picked.filter((id) => id !== circle.id) : [...picked, circle.id])} style={[s.pick, on && { backgroundColor: Ink.text }]}>
              <View style={s.thumb}><Cover circle={circle} /></View>
              <T as="label" color={on ? Ink.white : Ink.text} style={{ fontSize: 15 }}>{circle.name}</T>
              {on && <Ionicons name="checkmark" size={17} color={Ink.white} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  pick: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 46, paddingLeft: 6, paddingRight: 15, borderRadius: 23, backgroundColor: Ink.glass },
  thumb: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden' },
});
