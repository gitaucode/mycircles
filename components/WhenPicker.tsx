import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { T } from './ui';
import { Ink } from '../constants/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const atMidnight = (offset: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset); return d; };

// A day and a time, picked by tapping. Same on every phone, with no native calendar to install.
export default function WhenPicker({ value, onChange }: { value: Date | null; onChange: (next: Date) => void }) {
  const days = useMemo(() => Array.from({ length: 90 }, (_, i) => atMidnight(i)), []);
  const times = useMemo(() => Array.from({ length: 36 }, (_, i) => (i + 12) % 48), []); // 6:00 first, round to 5:30
  const now = Date.now();
  const pick = (day: Date, half: number) => { const d = new Date(day); d.setHours(Math.floor(half / 2), (half % 2) * 30); onChange(d); };
  const half = value ? value.getHours() * 2 + (value.getMinutes() >= 30 ? 1 : 0) : 24;
  const day = value ?? days[0];
  return (
    <View style={{ gap: 10 }}>
      <T as="label">When?</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
        {days.map((d, i) => {
          const on = Boolean(value) && d.toDateString() === day.toDateString();
          return (
            <Pressable key={i} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
              onPress={() => pick(d, i === 0 && value === null ? Math.min(47, new Date().getHours() * 2 + 2) : half)} style={[s.day, on && s.on]}>
              <T as="small" color={on ? Ink.white : Ink.soft} style={{ fontSize: 13 }}>{i === 0 ? 'Today' : d.toLocaleDateString([], { weekday: 'short' })}</T>
              <T as="heading" color={on ? Ink.white : Ink.text}>{d.getDate()}</T>
              <T as="small" color={on ? Ink.white : Ink.soft} style={{ fontSize: 13 }}>{d.toLocaleDateString([], { month: 'short' })}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
        {times.map((h) => {
          const at = new Date(day); at.setHours(Math.floor(h / 2), (h % 2) * 30, 0, 0);
          const on = Boolean(value) && h === half;
          const label = `${pad(Math.floor(h / 2))}:${h % 2 ? '30' : '00'}`;
          return (
            <Pressable key={h} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: +at < now }} accessibilityLabel={label} disabled={+at < now}
              onPress={() => pick(day, h)} style={[s.time, on && s.on, +at < now && { opacity: 0.35 }]}>
              <T as="label" color={on ? Ink.white : Ink.text}>{label}</T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// The camera opens when the day starts, and the photos come out at 9 the next morning.
export function momentTimes(starts: Date) {
  const opens = new Date(starts); opens.setHours(0, 0, 0, 0);
  const reveals = new Date(opens); reveals.setDate(reveals.getDate() + 1); reveals.setHours(9, 0, 0, 0);
  return { startsAt: starts.toISOString(), opensAt: opens.toISOString(), revealsAt: reveals.toISOString() };
}

const s = StyleSheet.create({
  day: { width: 62, paddingVertical: 9, borderRadius: 20, alignItems: 'center', backgroundColor: Ink.glass },
  time: { minHeight: 44, paddingHorizontal: 15, borderRadius: 22, justifyContent: 'center', backgroundColor: Ink.glass },
  on: { backgroundColor: Ink.text },
});
