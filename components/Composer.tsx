import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Face, IconButton, T } from './ui';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { Side } from '../lib/feedSide';
import { sendPhoto } from '../lib/startPhoto';

// The way in to posting. It posts to the side of the feed you are looking at, and says so.
export default function Composer({ side }: { side: Side }) {
  const { user } = useAuth();
  const ask = side === 'everyone' ? "What's on your mind?" : 'Tell your circles something';
  const write = () => router.push({ pathname: '/modal/new-post', params: { side } });
  async function photo() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) { sendPhoto(result.assets[0]); write(); }
  }
  return (
    <View style={s.row}>
      <Face face={user} size={42} />
      <Pressable accessibilityRole="button" accessibilityLabel={ask} onPress={write} style={({ pressed }) => [s.box, pressed && { opacity: 0.7 }]}>
        <T color={Ink.soft} numberOfLines={1}>{ask}</T>
      </Pressable>
      <IconButton icon="image-outline" label="Post a photo" size={25} onPress={photo} />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 8, paddingVertical: 12 },
  box: { flex: 1, minHeight: 46, borderRadius: 23, justifyContent: 'center', paddingHorizontal: 18, backgroundColor: '#211F27' },
});
