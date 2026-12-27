import { SongChip } from '../../components/Songs';
import { hasClip, isOn, stop } from '../../lib/music';
import { pickSong } from '../../lib/pickSong';
import React, { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import EditButton from '../../components/EditButton';
import CirclePicks, { startPicks } from '../../components/CirclePicks';
import { Button, IconButton, Sheet, T, night } from '../../components/ui';
import { Font, glowOf, Night as Ink } from '../../constants/theme';
import { addStory, LinkInfo, uploadMedia } from '../../data/api';
import { editPhoto } from '../../lib/photoEditor';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

function NewStory() {
  const { circle } = useLocalSearchParams<{ circle?: string }>();
  const { circles } = useCircles();
  const toast = useToast();
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [text, setText] = useState('');
  const [tone, setTone] = useState(() => Math.floor(Math.random() * 8));
  const [picked, setPicked] = useState<string[] | null>(null);
  const [song, setSong] = useState<LinkInfo | null>(null);
  const [busy, setBusy] = useState(false);
  // It stops with the page, unless you already had it on.
  useEffect(() => () => { if (song && isOn(song)) stop(); }, [song]);
  const to = picked ?? startPicks(circle, circles);

  async function choose(from: 'camera' | 'library') {
    if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast.show('Allow camera access in your settings first.', 'error');
    const result = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) setPhoto(result.assets[0]);
  }
  async function edit() {
    if (!photo) return;
    const done = await editPhoto([photo.uri], { circle: to.length === 1 ? circles.find((c) => c.id === to[0])?.name : undefined });
    if (done) setPhoto(done as ImagePicker.ImagePickerAsset);
  }
  async function share() {
    setBusy(true);
    try {
      const mediaId = photo ? (await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg')).id : undefined;
      await addStory({ kind: photo ? 'photo' : 'text', mediaId, text, tone, song: song?.url, circleIds: to });
      router.replace('/(tabs)/home');
      toast.show('Added. It disappears in 24 hours.', 'success');
    } catch (e: any) { toast.show(e?.message ?? 'Not shared. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <Sheet title="Add to a story" footer={<Button label="Share for 24 hours" busy={busy} disabled={!to.length || (!photo && !song && !text.trim())} onPress={share} />}>
      <View style={s.canvas}>
        <LinearGradient colors={glowOf(tone)} style={StyleSheet.absoluteFill} />
        {photo && <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} resizeMode={photo.width / photo.height > 0.76 ? 'contain' : 'cover'} />}
        {photo && <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.7)']} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />}
        <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel={photo ? 'Add a caption' : 'Say something'} value={text} onChangeText={setText} multiline maxLength={photo ? 120 : 240}
          placeholder={photo ? 'Add a caption' : 'Say something'} placeholderTextColor="rgba(255,255,255,0.6)" style={[s.words, photo && s.caption]} />
        {song && <View style={s.song}><SongChip song={song} onRemove={() => setSong(null)} /></View>}
        {photo && <EditButton onPress={edit} />}
        <View style={s.tools}>
          {photo ? <IconButton icon="close" label="Remove photo" back="rgba(10,8,14,0.5)" onPress={() => setPhoto(null)} /> : (
            <Pressable accessibilityRole="button" accessibilityLabel="Change colour" onPress={() => setTone((tone + 1) % 8)} style={s.swatch}><LinearGradient colors={glowOf(tone + 1)} style={StyleSheet.absoluteFill} /></Pressable>
          )}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Take a photo" kind="glass" icon="camera-outline" onPress={() => choose('camera')} style={{ flex: 1, paddingHorizontal: 8 }} />
        <Button label="Choose one" kind="glass" icon="image-outline" onPress={() => choose('library')} style={{ flex: 1, paddingHorizontal: 8 }} />
      </View>
      <Button label={song ? 'Change the song' : 'Add a song'} kind="glass" icon="musical-notes-outline" onPress={async () => { const next = await pickSong('Add'); if (next && !hasClip(next)) toast.show('Stories only take songs from the search.', 'info'); else if (next) setSong(next); }} />
      <CirclePicks picked={to} onChange={setPicked} />
      <T as="small" color={Ink.soft}>Everyone in a circle adds to the same story, so yours sits next to theirs.</T>
    </Sheet>
  );
}

const s = StyleSheet.create({
  canvas: { width: '100%', maxWidth: 300, alignSelf: 'center', aspectRatio: 0.72, borderRadius: 32, overflow: 'hidden', justifyContent: 'center' },
  words: { zIndex: 1, position: 'relative', paddingHorizontal: 24, textAlign: 'center', fontFamily: Font.strong, fontSize: 27, lineHeight: 33, letterSpacing: -0.7, color: Ink.text, minHeight: 150, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 14, minHeight: 0, fontSize: 19, lineHeight: 25, letterSpacing: -0.3 },
  song: { zIndex: 2, position: 'absolute', top: 12, left: 12, right: 64, alignItems: 'flex-start' },
  tools: { zIndex: 2, position: 'absolute', top: 12, right: 12 },
  swatch: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden', borderWidth: 2, borderColor: Ink.text },
});

export default night(NewStory);
