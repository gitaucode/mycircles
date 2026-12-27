import Pic from './Pic';
import React, { ReactNode, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, OnPhoto } from './ui';
import { Font, Night as Ink } from '../constants/theme';

const lifted = new Set<string>(); // photos you already chose to see stay open while the app is

// A photo marked Sensitive: blurred past recognising until you tap it. `children` is the photo itself.
export default function Veiled({ uri, id, ratio, children }: { uri: string; id: string; ratio: number; children: ReactNode }) {
  const [open, setOpen] = useState(lifted.has(id));
  if (open) return <>{children}</>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Sensitive photo. Tap to see it" onPress={() => { lifted.add(id); setOpen(true); }} style={{ width: '100%', aspectRatio: ratio, overflow: 'hidden', backgroundColor: '#1D1B21' }}>
      <Pic uri={uri} accessible={false} blurRadius={Platform.OS === 'web' ? 60 : 90} resizeMode="cover" style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.2 }] }]} />
      <OnPhoto><View style={s.over}>
        <Ionicons name="eye-off-outline" size={30} color={Ink.text} />
        <T as="label" style={{ fontFamily: Font.strong }}>Sensitive photo</T>
        <T as="small" color={Ink.soft}>Tap to see it</T>
      </View></OnPhoto>
    </Pressable>
  );
}

const s = StyleSheet.create({ over: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 16, backgroundColor: 'rgba(15,14,18,0.62)' } });
