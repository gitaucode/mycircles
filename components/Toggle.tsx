import React from 'react';
import { Pressable, View } from 'react-native';
import { T } from './ui';
import { Ink } from '../constants/theme';

export default function Toggle({ label, note, on, disabled, onChange }: { label: string; note?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} aria-checked={on} disabled={disabled} onPress={() => onChange(!on)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, opacity: disabled ? 0.6 : 1 }}>
      <View style={{ flex: 1, gap: 2 }}><T as="label">{label}</T>{note ? <T as="small">{note}</T> : null}</View>
      <View style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: on ? Ink.accent : '#4A4653', alignItems: on ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: Ink.text }} />
      </View>
    </Pressable>
  );
}
