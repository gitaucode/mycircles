import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { OnPhoto, T } from './ui';
import { Night as Ink } from '../constants/theme';

// Sits on a photo you just picked and opens filters, frames, stickers and words.
export default function EditButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Edit photo" onPress={onPress} style={({ pressed }) => [s.edit, pressed && { opacity: 0.8 }]}>
      <Ionicons name="color-wand" size={18} color={Ink.white} />
      <OnPhoto><T as="label" color={Ink.white}>Edit</T></OnPhoto>
    </Pressable>
  );
}

const s = StyleSheet.create({ edit: { position: 'absolute', zIndex: 3, left: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 7, height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: Ink.text } });
