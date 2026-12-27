import React from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Cover, T, OnPhoto } from './ui';
import { Ink } from '../constants/theme';
import { SITE } from '../constants/server';
import { useToast } from '../providers/ToastProvider';
import { Circle } from '../data/mockData';

// Ready-made covers, for when nobody has a good photo yet. The files are in public/covers.
const READY = [['palms', 'Palm trees'], ['city', 'The city by day'], ['night', 'The city at night'], ['beach', 'The beach'], ['football', 'Football'], ['nyama', 'Barbecue'], ['food', 'A plate of food']] as const;
const at = (name: string) => `${Platform.OS === 'web' ? '' : SITE}/covers/${name}.jpg`;
const START: Partial<Record<Circle['type'], string>> = { Friends: 'palms', Family: 'food', Campus: 'city', Work: 'city', Creators: 'night' };
export const startCover = (type?: Circle['type']) => at(START[type ?? 'Friends'] ?? 'palms');

// The card as it will look on the Circles page, then your own photo, then the ready-made ones.
export default function CoverPicker({ name, value, onChange }: { name: string; value?: string | null; onChange: (uri: string) => void }) {
  const toast = useToast();
  async function pick(camera: boolean) {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast.show('Allow camera access in your phone settings first.', 'error');
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [4, 5], quality: 0.8 };
    const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) onChange(result.assets[0].uri);
  }
  return (
    <View style={{ gap: 20, alignItems: 'center' }}>
      <View style={s.card}>
        <Cover circle={{ coverUri: value ?? undefined }} />
        <LinearGradient colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.9)']} locations={[0.45, 1]} style={StyleSheet.absoluteFill} />
        <OnPhoto><T as="title" numberOfLines={2}>{name}</T></OnPhoto>
      </View>
      <T color={Ink.soft} style={{ textAlign: 'center' }}>A photo of all of you works best. Anyone in the circle can change it later.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
        <Button label="Choose photo" icon="image-outline" kind="quiet" onPress={() => pick(false)} />
        <Button label="Take one" icon="camera-outline" kind="quiet" onPress={() => pick(true)} />
      </View>
      <View style={{ gap: 12, alignSelf: 'stretch' }}>
        <T as="label" style={{ textAlign: 'center' }}>Or start with one of these</T>
        <View style={s.ready}>
          {READY.map(([file, label]) => {
            const on = value === at(file);
            return (
              <Pressable key={file} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(at(file))} style={[s.option, on && { borderColor: Ink.text }]}>
                <Image source={{ uri: at(`${file}-s`) }} style={s.small} />
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { width: 232, height: 300, borderRadius: 34, overflow: 'hidden', justifyContent: 'flex-end', padding: 20, backgroundColor: Ink.wash },
  ready: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  option: { padding: 3, borderRadius: 22, borderWidth: 2.5, borderColor: 'transparent' },
  small: { width: 66, height: 82, borderRadius: 17, backgroundColor: Ink.wash },
});
