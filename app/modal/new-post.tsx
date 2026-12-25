import React, { useState } from 'react';
import { Image, Platform, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import Toggle from '../../components/Toggle';
import EditButton from '../../components/EditButton';
import CirclePicks from '../../components/CirclePicks';
import { Button, glass, IconButton, Sheet, T } from '../../components/ui';
import { Font, Ink } from '../../constants/theme';
import { addPublicPost, getLink, postMessage, uploadMedia } from '../../data/api';
import { setFeedSide, Side } from '../../lib/feedSide';
import { editPhoto } from '../../lib/photoEditor';
import { takePhoto } from '../../lib/startPhoto';
import { playableLink } from '../../components/LinkCard';
import { useAuth } from '../../contexts/AuthContext';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

// Stays, unlike a story. Public unless you turn that off, and shared to your circles only if you ask for it.
// The button always says who will see it.
export default function NewPost() {
  const { circle, side } = useLocalSearchParams<{ circle?: string; side?: Side }>();
  const { circles } = useCircles();
  const { user } = useAuth();
  const toast = useToast();
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(takePhoto);
  const [text, setText] = useState('');
  // Opened from inside a circle, it starts out for that circle alone. From the circles side of the feed, for all of them.
  const inside = Boolean(circle) || side === 'circles';
  const [open, setOpen] = useState(!inside);
  const [sharing, setSharing] = useState(inside);
  const [picked, setPicked] = useState<string[] | null>(circle ? [circle] : null); // null: all of them
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [postId] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const to = sharing ? picked ?? circles.map((c) => c.id) : [];
  const where = to.length === 1 ? circles.find((c) => c.id === to[0])?.name ?? '1 circle' : `${to.length} circles`;
  const label = open ? (to.length ? `Post publicly and to ${where}` : 'Post publicly') : to.length ? `Post to ${where}` : 'Choose who sees it';

  async function choose(from: 'camera' | 'library') {
    if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast.show('Allow camera access in your settings first.', 'error');
    const result = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) setPhoto(result.assets[0]);
  }
  async function edit() {
    if (!photo) return;
    // A circle's name only goes on the picture by itself when the post started inside that circle.
    const done = await editPhoto([photo.uri], { circle: circles.find((c) => c.id === circle)?.name, who: user ? `${user.name.split(' ')[0]} & friends` : undefined });
    if (done) setPhoto(done as ImagePicker.ImagePickerAsset);
  }
  async function share() {
    setBusy(true);
    const words = text.trim(), link = playableLink(words), sent = [...done];
    try {
      if (link) await getLink(link).catch(() => null);
      if (open && !sent.includes('public')) {
        const mediaId = photo ? (await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg')).id : undefined;
        await addPublicPost({ text: words || undefined, mediaId });
        sent.push('public');
      }
      for (const id of to.filter((c) => !sent.includes(c))) { // trying again never posts twice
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
            <Image source={{ uri: photo.uri }} style={[s.photo, photo.width && photo.height ? { aspectRatio: Math.min(1.6, Math.max(0.8, photo.width / photo.height)) } : null]} resizeMode="cover" />
            <View style={{ position: 'absolute', top: 8, right: 8 }}><IconButton icon="close" label="Remove photo" back="rgba(10,8,14,0.55)" onPress={() => setPhoto(null)} /></View>
            <EditButton onPress={edit} />
          </View>
        )}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Take a photo" kind="glass" icon="camera-outline" onPress={() => choose('camera')} style={{ flex: 1, paddingHorizontal: 8 }} />
        <Button label="Choose one" kind="glass" icon="image-outline" onPress={() => choose('library')} style={{ flex: 1, paddingHorizontal: 8 }} />
      </View>
      <View style={[s.who, glass]}>
        <View style={s.option}>
          <Toggle label="Public" on={open} onChange={setOpen}
            note={open ? 'Anyone on My Circles can see it and comment. It shows your name, photo and username.' : 'Off: only the circles you share it to can see it.'} />
        </View>
        {circles.length > 0 && (
          <View style={[s.option, { borderTopWidth: 1, borderTopColor: Ink.glassEdge }]}>
            <Toggle label="Share to my circles" on={sharing} onChange={setSharing} note="Also puts it on their feed and in the chat." />
            {sharing && <CirclePicks which picked={to} onChange={setPicked} />}
          </View>
        )}
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: 28, padding: 12, gap: 12 },
  words: { minHeight: 110, paddingHorizontal: 8, paddingTop: 6, textAlignVertical: 'top', fontFamily: Font.regular, fontSize: 19, lineHeight: 26, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
  who: { borderRadius: 24, overflow: 'hidden' },
  option: { gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  photo: { width: '100%', aspectRatio: 1, borderRadius: 20 },
});
