import React, { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Button, Face } from './ui';
import { USER_AVATARS } from '../constants/assets';
import { Ink } from '../constants/theme';
import { AuthUser } from '../data/api';
import { useToast } from '../providers/ToastProvider';

export type Picture = { avatarId?: string; photoUri?: string | null };

export default function PicturePicker({ user, value, onChange, frame }: { user: Pick<AuthUser, 'initials' | 'gradientIndex'> | null; value: Picture; onChange: (next: Picture) => void; frame?: (face: ReactNode) => ReactNode }) {
  const toast = useToast();
  async function pick(from: 'camera' | 'library') {
    const permission = from === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') {
      toast.show(`Allow ${from === 'camera' ? 'camera' : 'photo'} access in your phone settings first.`, 'error');
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 };
    const result = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled && result.assets[0]) onChange({ photoUri: result.assets[0].uri });
  }
  const face = <Face face={{ initials: user?.initials, gradientIndex: user?.gradientIndex, ...value }} size={140} />;
  return (
    <View style={{ gap: 26, alignItems: 'center' }}>
      {frame ? frame(face) : face}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Choose photo" icon="image-outline" kind="quiet" onPress={() => pick('library')} />
        <Button label="Take one" icon="camera-outline" kind="quiet" onPress={() => pick('camera')} />
      </View>
      <View style={s.grid}>
        {Object.keys(USER_AVATARS).map((id, i) => {
          const on = !value.photoUri && value.avatarId === id;
          return (
            <Pressable key={id} accessibilityRole="radio" accessibilityLabel={`Character ${i + 1}`} accessibilityState={{ checked: on }}
              onPress={() => onChange({ avatarId: id, photoUri: null })} style={[s.option, on && { borderColor: Ink.text }]}>
              <Face face={{ avatarId: id }} size={78} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, maxWidth: 300 },
  option: { padding: 3, borderRadius: 46, borderWidth: 3, borderColor: 'transparent' },
});
