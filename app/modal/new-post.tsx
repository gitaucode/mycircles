import React, { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import CirclePicks from '../../components/CirclePicks';
import { Button, glass, IconButton, Sheet, T } from '../../components/ui';
import { Font, Ink } from '../../constants/theme';
import { addPublicPost, getLink, postMessage, uploadMedia } from '../../data/api';
import { feedSide, setFeedSide } from '../../lib/feedSide';
import { playableLink } from '../../components/LinkCard';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

type Audience = 'everyone' | 'circles' | 'some';

// Stays, unlike a story. For everyone, or on the feed and in the chat of your circles.
// The audience is already set when this opens, and the button always says who will see it.
export default function NewPost() {
  const { circle } = useLocalSearchParams<{ circle?: string }>();
  const { circles } = useCircles();
  const toast = useToast();
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string[]>(circle ? [circle] : []);
  const [chosen, setChosen] = useState<Audience | null>(circle ? 'some' : null);
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [postId] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const audience: Audience = !circles.length ? 'everyone' : chosen === 'some' && circles.length === 1 ? 'circles' : chosen ?? (feedSide() === 'everyone' ? 'everyone' : 'circles');
  const to = audience === 'circles' ? circles.map((c) => c.id) : audience === 'some' ? picked : [];
  const open = audience === 'everyone';
  const one = to.length === 1 ? circles.find((c) => c.id === to[0])?.name : undefined;
  const label = open ? 'Post to everyone' : one ? `Post to ${one}` : to.length ? `Post to ${to.length} circles` : 'Choose a circle';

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
      if (open) {
        const mediaId = photo ? (await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg')).id : undefined;
        await addPublicPost({ text: words || undefined, mediaId });
      } else for (const id of to.filter((c) => !sent.includes(c))) { // trying again never posts twice
        if (photo) {
          const { id: mediaId } = await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg', id);
          await postMessage(id, { type: 'memory', mediaId, memoryCaption: words || undefined, postId });
        } else await postMessage(id, { type: 'text', text: words, postId });
        sent.push(id);
      }
      setFeedSide(open ? 'everyone' : 'circles');
      router.replace({ pathname: '/(tabs)/home', params: { side: open ? 'everyone' : 'circles', at: String(Date.now()) } });
      toast.show('Posted', 'success');
    } catch (e: any) { setDone(sent); toast.show(e?.message ?? 'Not posted. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <Sheet title="New post" footer={<Button label={label} busy={busy} disabled={(!open && !to.length) || (!photo && !text.trim())} onPress={share} />}>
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
      {circles.length > 0 && (
        <View style={{ gap: 10 }}>
          <T as="label">Who can see it?</T>
          <View accessibilityRole="radiogroup" style={[s.who, glass]}>
            {([['circles', 'people', circles.length === 1 ? circles[0].name : 'All my circles', 'On their feed and in the chat'], ...(circles.length > 1 ? [['some', 'checkmark-circle', 'Only some circles', 'You pick which']] : []), ['everyone', 'globe', 'Everyone', 'Anyone on My Circles can see it and comment']] as [Audience, 'people' | 'checkmark-circle' | 'globe', string, string][]).map(([id, icon, name, note], i) => (
              <Pressable key={id} accessibilityRole="radio" accessibilityLabel={name} aria-checked={audience === id} onPress={() => setChosen(id)} style={[s.option, i > 0 && { borderTopWidth: 1, borderTopColor: Ink.glassEdge }]}>
                <Ionicons name={`${icon}-outline`} size={22} color={Ink.text} />
                <View style={{ flex: 1 }}><T as="label">{name}</T><T as="small">{note}</T></View>
                <Ionicons name={audience === id ? 'radio-button-on' : 'radio-button-off'} size={22} color={audience === id ? Ink.accent : Ink.muted} />
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {audience === 'some' && <CirclePicks which picked={picked} onChange={setPicked} />}
      {open && <T as="small" color={Ink.soft}>Public posts show your name, photo and username, not a name you use in a circle.</T>}
    </Sheet>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: 28, padding: 12, gap: 12 },
  words: { minHeight: 110, paddingHorizontal: 8, paddingTop: 6, textAlignVertical: 'top', fontFamily: Font.regular, fontSize: 19, lineHeight: 26, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
  who: { borderRadius: 24, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 62, paddingHorizontal: 16, paddingVertical: 9 },
  photo: { width: '100%', aspectRatio: 1, borderRadius: 20 },
});
