import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import CirclePicks from './CirclePicks';
import EditButton from './EditButton';
import { playableLink } from './LinkCard';
import { Button, Face, IconButton, T } from './ui';
import { Font, Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { addPublicPost, getLink, postMessage, uploadMedia } from '../data/api';
import { useCircles } from '../hooks/useCircles';
import { Side } from '../lib/feedSide';
import { editPhoto } from '../lib/photoEditor';
import { takePhoto } from '../lib/startPhoto';
import { useToast } from '../providers/ToastProvider';

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

// Posting happens right here in the feed. It goes to the side you are looking at, and says who will see it.
// `start` changes when another page sends you here to write, perhaps for one circle.
export default function Composer({ side, start, circle, onPosted }: { side: Side; start?: string; circle?: string; onPosted: () => void }) {
  const { user } = useAuth();
  const { circles } = useCircles();
  const toast = useToast();
  const box = useRef<TextInput>(null);
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [picked, setPicked] = useState<string[] | null>(null); // null: all of them
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const post = useRef({ id: newId(), sent: [] as string[] }); // so trying again after a dropped connection never posts twice
  const everyone = side === 'everyone';
  const to = (picked ?? circles.map((c) => c.id)).filter((id) => circles.some((c) => c.id === id));
  const only = to.length === 1 ? circles.find((c) => c.id === to[0])?.name : undefined;
  const who = everyone ? 'Everyone can see this' : only ?? (!to.length ? 'Choose a circle' : to.length === circles.length ? `All ${to.length} of your circles` : `${to.length} circles`);
  const open = writing || Boolean(photo);
  const ask = everyone ? "What's on your mind?" : 'Tell your circles something';

  useEffect(() => {
    if (!start) return;
    const waiting = takePhoto();
    if (waiting) setPhoto(waiting);
    setPicked(circle ? [circle] : null); setWriting(true);
    const timer = setTimeout(() => box.current?.focus(), 350); // once the page has settled
    return () => clearTimeout(timer);
  }, [start, circle]);

  function clear() {
    post.current = { id: newId(), sent: [] };
    setText(''); setPhoto(null); setPicked(null); setChoosing(false); setWriting(false); box.current?.blur();
  }
  async function choose(from: 'camera' | 'library') {
    if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast.show('Allow camera access in your settings first.', 'error');
    const result = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) { setPhoto(result.assets[0]); setWriting(true); }
  }
  async function edit() {
    if (!photo) return;
    // A circle's name only goes on the picture by itself when that circle is the only one who will see it.
    const done = await editPhoto([photo.uri], { circle: everyone ? undefined : only, who: user?.name.split(' ')[0] });
    if (done) setPhoto(done as ImagePicker.ImagePickerAsset);
  }
  async function share() {
    setBusy(true);
    const words = text.trim(), link = playableLink(words), { id: postId, sent } = post.current;
    try {
      if (link) await getLink(link).catch(() => null);
      if (everyone) {
        const mediaId = photo ? (await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg')).id : undefined;
        await addPublicPost({ text: words || undefined, mediaId });
      } else for (const id of to.filter((c) => !sent.includes(c))) {
        if (photo) {
          const { id: mediaId } = await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg', id);
          await postMessage(id, { type: 'memory', mediaId, memoryCaption: words || undefined, postId });
        } else await postMessage(id, { type: 'text', text: words, postId });
        sent.push(id);
      }
      clear(); onPosted(); toast.show('Posted', 'success');
    } catch (e: any) { toast.show(e?.message ?? 'Not posted. Try again.', 'error'); }
    finally { setBusy(false); }
  }

  return (
    <View style={s.all}>
      <View style={s.row}>
        <Face face={user} size={42} />
        <View style={[s.box, open && { borderRadius: 24, marginRight: 8 }]}>
          <TextInput ref={box} accessibilityLabel={ask} value={text} onChangeText={setText} onFocus={() => setWriting(true)} multiline maxLength={500} editable={!busy}
            placeholder={ask} placeholderTextColor={Ink.soft} style={[s.words, open && { minHeight: 84 }]} />
        </View>
        {!open && <IconButton icon="image-outline" label="Post a photo" size={25} onPress={() => choose('library')} />}
      </View>
      {open && (
        <View style={s.more}>
          {photo && (
            <View>
              <Image source={{ uri: photo.uri }} accessibilityLabel="Your photo" resizeMode="cover" style={[s.photo, { aspectRatio: photo.width && photo.height ? Math.min(1.6, Math.max(0.8, photo.width / photo.height)) : 1 }]} />
              <View style={s.drop}><IconButton icon="close" label="Remove photo" back="rgba(10,8,14,0.55)" onPress={() => setPhoto(null)} /></View>
              <EditButton onPress={edit} />
            </View>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={everyone ? who : `${who}. Change who sees it`} disabled={everyone || circles.length < 2} onPress={() => setChoosing(!choosing)} style={s.who}>
            <Ionicons name={everyone ? 'globe-outline' : 'lock-closed'} size={everyone ? 16 : 14} color={Ink.muted} />
            <T as="small" color={Ink.soft} numberOfLines={1} style={{ flexShrink: 1 }}>{who}</T>
            {!everyone && circles.length > 1 && <Ionicons name={choosing ? 'chevron-up' : 'chevron-down'} size={16} color={Ink.muted} />}
          </Pressable>
          {choosing && !everyone && <CirclePicks which picked={to} onChange={setPicked} />}
          <View style={s.tools}>
            <IconButton icon="camera-outline" label="Take a photo" size={25} disabled={busy} onPress={() => choose('camera')} />
            <IconButton icon="image-outline" label="Choose a photo" size={24} disabled={busy} onPress={() => choose('library')} />
            <View style={{ flex: 1 }} />
            <Button label="Cancel" kind="quiet" disabled={busy} onPress={clear} style={s.small} />
            <Button label="Post" busy={busy} disabled={(!text.trim() && !photo) || (!everyone && !to.length)} onPress={share} style={[s.small, { minWidth: 84 }]} />
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  all: { paddingVertical: 12, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingLeft: 16, paddingRight: 8 },
  box: { flex: 1, minHeight: 46, borderRadius: 23, paddingHorizontal: 18, backgroundColor: '#211F27' },
  words: { minHeight: 46, maxHeight: 220, paddingTop: 11, paddingBottom: 11, textAlignVertical: 'top', fontFamily: Font.regular, fontSize: 16, lineHeight: 23, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
  more: { paddingLeft: 16, paddingRight: 16, gap: 8 },
  photo: { width: '100%', borderRadius: 22, backgroundColor: Ink.wash },
  drop: { position: 'absolute', top: 8, right: 8 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 40, alignSelf: 'flex-start', maxWidth: '100%', paddingLeft: 4, paddingRight: 8 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: -8 },
  small: { minHeight: 44, paddingHorizontal: 18 },
});
