import React, { useState } from 'react';
import { Image, Platform, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import CirclePicks, { startPicks } from '../../components/CirclePicks';
import { Button, glass, IconButton, Sheet, T } from '../../components/ui';
import { Font, Ink } from '../../constants/theme';
import { getLink, postMessage, uploadMedia } from '../../data/api';
import { playableLink } from '../../components/LinkCard';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

// Stays, unlike a story. It goes on the feed and in the chat of each circle you pick.
export default function NewPost() {
  const { circle } = useLocalSearchParams<{ circle?: string }>();
  const { circles } = useCircles();
  const toast = useToast();
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string[] | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [postId] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const to = picked ?? startPicks(circle, circles);

  async function choose(from: 'camera' | 'library') {
    if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast.show('Allow camera access in your settings first.', 'error');
    const result = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) setPhoto(result.assets[0]);
  }
  async function share() {
    setBusy(true);
    const words = text.trim(), link = playableLink(words), sent = [...done];
    try {
      if (link) await getLink(link).catch(() => null);
      for (const id of to.filter((c) => !sent.includes(c))) { // trying again never posts twice
        if (photo) {
          const { id: mediaId } = await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg', id);
          await postMessage(id, { type: 'memory', mediaId, memoryCaption: words || undefined, postId });
        } else await postMessage(id, { type: 'text', text: words, postId });
        sent.push(id);
      }
      router.replace('/(tabs)/home');
      toast.show('Posted', 'success');
    } catch (e: any) { setDone(sent); toast.show(e?.message ?? 'Not posted. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <Sheet title="New post" footer={<Button label="Post" busy={busy} disabled={!to.length || (!photo && !text.trim())} onPress={share} />}>
      <View style={[s.box, glass]}>
        <TextInput accessibilityLabel="Write a post" value={text} onChangeText={setText} multiline autoFocus maxLength={500} placeholder="Write something, or paste a TikTok or song link" placeholderTextColor={Ink.soft} style={s.words} />
        {photo && (
          <View>
            <Image source={{ uri: photo.uri }} style={s.photo} resizeMode="cover" />
            <View style={{ position: 'absolute', top: 8, right: 8 }}><IconButton icon="close" label="Remove photo" back="rgba(10,8,14,0.55)" onPress={() => setPhoto(null)} /></View>
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Take a photo" kind="glass" icon="camera-outline" onPress={() => choose('camera')} style={{ flex: 1, paddingHorizontal: 8 }} />
        <Button label="Choose one" kind="glass" icon="image-outline" onPress={() => choose('library')} style={{ flex: 1, paddingHorizontal: 8 }} />
      </View>
      <CirclePicks picked={to} onChange={setPicked} />
      <T as="small" color={Ink.soft}>It stays on the feed and shows up in the chat too.</T>
    </Sheet>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: 28, padding: 12, gap: 12 },
  words: { minHeight: 110, paddingHorizontal: 8, paddingTop: 6, textAlignVertical: 'top', fontFamily: Font.regular, fontSize: 19, lineHeight: 26, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
  photo: { width: '100%', aspectRatio: 1, borderRadius: 20 },
});
