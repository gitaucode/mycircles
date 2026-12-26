import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import CirclePicks from '../../components/CirclePicks';
import EditButton from '../../components/EditButton';
import Ghost from '../../components/Ghost';
import { playableLink } from '../../components/LinkCard';
import { Button, Confirm, Face, goBack, IconButton, T, TapAway } from '../../components/ui';
import { Font, Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { addPublicPost, ApiError, getLink, postMessage, uploadMedia } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { setFeedSide, setLastSide, Side } from '../../lib/feedSide';
import { editPhoto } from '../../lib/photoEditor';
import { takePhoto } from '../../lib/startPhoto';
import { useToast } from '../../providers/ToastProvider';

const GHOST = [[1, '1 hour'], [24, '24 hours'], [72, '3 days'], [168, '1 week'], [0, 'Keep it']] as const;

// Room to write, with everything else just above the keyboard. The line there says who will see it, and a tap changes that.
// Sharing to circles comes later, from the post itself.
export default function NewPost() {
  const { circle, side } = useLocalSearchParams<{ circle?: string; side?: Side }>();
  const { user } = useAuth();
  const { circles, isLoading, error } = useCircles();
  const toast = useToast();
  const box = useRef<TextInput>(null);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(takePhoto);
  const [wants, setWants] = useState<Side>(side === 'circles' ? 'circles' : 'everyone');
  const [ghost, setGhost] = useState(0); // hours until it goes; 0 stays
  const [haunting, setHaunting] = useState(false); // picking how long
  const [picked, setPicked] = useState<string[] | null>(circle ? [circle] : null); // null: all of them
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [sensitive, setSensitive] = useState(false);
  const [refused, setRefused] = useState(''); // why the last photo cannot go up
  const [postId] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const sent = useRef<string[]>([]); // so trying again after a dropped connection never posts twice
  const everyone = wants === 'everyone';
  const to = (picked ?? circles.map((c) => c.id)).filter((id) => circles.some((c) => c.id === id));
  const only = to.length === 1 ? circles.find((c) => c.id === to[0])?.name : undefined;
  const who = everyone ? 'Everyone can see this' : only ? `Only ${only}` : !to.length ? 'Choose a circle' : to.length === circles.length ? `All ${to.length} of your circles` : `${to.length} of your circles`;
  // Only once we are sure there are no circles; a slow connection must never turn a private post public.
  useEffect(() => { if (!isLoading && !error && !circles.length && !circle) setWants('everyone'); }, [isLoading, error, circles.length, circle]);
  const started = Boolean(text.trim() || photo);
  const leave = () => (started ? setLeaving(true) : goBack());

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!started || busy) return busy; setLeaving(true); return true; });
    return () => sub.remove();
  }, [started, busy]);

  async function choose(from: 'camera' | 'library') {
    if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast.show('Allow camera access in your settings first.', 'error');
    const result = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) { setPhoto(result.assets[0]); setRefused(''); }
  }
  async function edit() {
    if (!photo) return;
    // A circle's name only goes on the picture by itself when that circle is the only one who will see it.
    const done = await editPhoto([photo.uri], { circle: everyone ? undefined : only, who: user?.name.split(' ')[0] });
    if (done) setPhoto(done as ImagePicker.ImagePickerAsset);
  }
  async function share() {
    setBusy(true); setRefused('');
    const words = text.trim(), link = playableLink(words);
    try {
      let news = 'Posted';
      if (link) await getLink(link).catch(() => null);
      if (everyone) {
        const mediaId = photo ? (await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg')).id : undefined;
        const up = await addPublicPost({ text: words || undefined, mediaId, sensitive: Boolean(photo) && sensitive, ghost: ghost || undefined });
        if (up.held) news = 'We’re checking your photo. It will show once someone has looked.';
        else if (up.sensitive && !sensitive) news = 'Posted, and blurred because it may upset some people';
      } else for (const id of to.filter((c) => !sent.current.includes(c))) {
        if (photo) {
          const { id: mediaId } = await uploadMedia(photo.uri, photo.mimeType || 'image/jpeg', id);
          await postMessage(id, { type: 'memory', mediaId, memoryCaption: words || undefined, postId });
        } else await postMessage(id, { type: 'text', text: words, postId });
        sent.current.push(id);
      }
      setFeedSide(wants); if (!circle) setLastSide(wants);
      if (router.canDismiss()) router.dismissAll(); // back out of whatever is open on top of the tabs
      router.navigate({ pathname: '/(tabs)/home', params: { side: wants, at: String(Date.now()) } });
      toast.show(news, 'success');
    } catch (e: any) {
      setBusy(false);
      if (e instanceof ApiError && e.status === 422) { setPhoto(null); setSensitive(false); return setRefused(e.message); }
      toast.show(e?.message ?? 'Not posted. Try again.', 'error');
    }
  }

  const option = (id: Side, icon: 'globe-outline' | 'lock-closed-outline', name: string, note: string) => (
    <Pressable accessibilityRole="radio" accessibilityLabel={name} aria-checked={wants === id} onPress={() => { setWants(id); if (id === 'everyone') setChoosing(false); }} style={s.option}>
      <Ionicons name={icon} size={22} color={Ink.text} />
      <View style={{ flex: 1 }}><T as="label">{name}</T><T as="small" color={Ink.muted}>{note}</T></View>
      <Ionicons name={wants === id ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={wants === id ? Ink.accent : Ink.muted} />
    </Pressable>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={s.page} behavior="padding">
        <View style={s.bar}>
          <IconButton icon="close" label="Close" size={27} disabled={busy} onPress={leave} />
          <View style={{ flex: 1 }} />
          <Button label="Post" busy={busy} disabled={!started || (!everyone && !to.length)} onPress={share} style={s.post} />
        </View>
        <View style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Face face={user} size={44} />
            <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" ref={box} accessibilityLabel="Write a post" value={text} onChangeText={setText} multiline autoFocus maxLength={500} editable={!busy} scrollEnabled={false}
              placeholder={everyone ? "What's on your mind?" : 'Tell your circles something'} placeholderTextColor={Ink.muted} style={s.words} />
          </View>
          {refused ? (
            <View accessibilityRole="alert" style={s.refused}>
              <Ionicons name="alert-circle-outline" size={23} color={Ink.accent} />
              <T style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{refused} {text.trim() ? 'Your words are still here. You can post them alone or pick another photo.' : 'You can pick another photo.'}</T>
            </View>
          ) : null}
          {photo ? (
            <View>
              <Image source={{ uri: photo.uri }} accessibilityLabel="Your photo" resizeMode="cover" style={[s.photo, { aspectRatio: photo.width && photo.height ? Math.min(1.6, Math.max(0.8, photo.width / photo.height)) : 1 }]} />
              <View style={s.drop}><IconButton icon="close" label="Remove photo" back="rgba(10,8,14,0.55)" onPress={() => setPhoto(null)} /></View>
              <EditButton onPress={edit} />
            </View>
          ) : <Pressable accessible={false} style={{ flex: 1, minHeight: 80 }} onPress={() => box.current?.focus()} />}
        </ScrollView>
        {haunting && <TapAway label="Close ghost post" onClose={() => setHaunting(false)} />}
        {choosing && <TapAway label="Close who sees it" onClose={() => setChoosing(false)} />}
        </View>
        {choosing && (
          <ScrollView style={s.choices} contentContainerStyle={{ gap: 4, padding: 12 }} keyboardShouldPersistTaps="handled">
            {option('everyone', 'globe-outline', 'Everyone', 'Anyone on My Circles can see it, comment and share it')}
            {option('circles', 'lock-closed-outline', 'My circles', 'Only the circles you pick')}
            {!everyone && <View style={{ paddingHorizontal: 8, paddingVertical: 8 }}><CirclePicks which picked={to} onChange={setPicked} /></View>}
          </ScrollView>
        )}
        {haunting && everyone && (
          <View style={[s.choices, { padding: 16, gap: 13 }]} accessibilityRole="radiogroup">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
              <Ghost size={30} filled eyes="#1D1B21" />
              <View style={{ flex: 1 }}><T as="label">Ghost post</T><T as="small" color={Ink.muted}>It disappears by itself, with its comments. Someone can still take a screenshot.</T></View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {GHOST.map(([hours, name]) => (
                <Pressable key={hours} accessibilityRole="radio" accessibilityLabel={hours ? `Gone after ${name}` : 'Keep it'} aria-checked={ghost === hours} onPress={() => { setGhost(hours); setHaunting(false); }} style={[s.mark, { marginLeft: 0, backgroundColor: ghost === hours ? Ink.text : '#2C2A33' }]}>
                  <T as="label" color={ghost === hours ? Ink.white : Ink.text} style={{ fontSize: 15 }}>{name}</T>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={circles.length ? `${who}. Change who sees it` : who} disabled={!circles.length || busy} onPress={() => { if (!choosing) Keyboard.dismiss(); setHaunting(false); setChoosing(!choosing); }} style={s.who}>
          <Ionicons name={everyone ? 'globe-outline' : 'lock-closed'} size={everyone ? 18 : 16} color={Ink.accent} />
          <T as="label" color={Ink.accent} numberOfLines={1} style={{ flexShrink: 1, fontSize: 15 }}>{who}</T>
          {circles.length > 0 && <Ionicons name={choosing ? 'chevron-down' : 'chevron-up'} size={17} color={Ink.accent} />}
        </Pressable>
        <View style={s.tools}>
          <IconButton icon="image-outline" label="Choose a photo" size={26} disabled={busy} onPress={() => choose('library')} />
          <IconButton icon="camera-outline" label="Take a photo" size={27} disabled={busy} onPress={() => choose('camera')} />
          {everyone && (
            <Pressable accessibilityRole="button" accessibilityLabel={ghost ? `Ghost post, gone after ${GHOST.find(([h]) => h === ghost)![1]}. Change` : 'Make it a ghost post'} disabled={busy} onPress={() => { if (!haunting) Keyboard.dismiss(); setChoosing(false); setHaunting(!haunting); }} style={[s.ghost, ghost > 0 && { backgroundColor: Ink.text }]}>
              <Ghost size={26} filled={ghost > 0} color={ghost ? Ink.white : Ink.text} eyes={Ink.text} />
              {ghost > 0 && <T as="label" color={Ink.white} style={{ fontSize: 15 }}>{GHOST.find(([h]) => h === ghost)![1]}</T>}
            </Pressable>
          )}
          {photo && everyone && (
            <Pressable accessibilityRole="switch" accessibilityLabel="Sensitive photo" aria-checked={sensitive} disabled={busy} onPress={() => { setSensitive(!sensitive); if (!sensitive) toast.show('People will tap to see it', 'success'); }} style={[s.mark, sensitive && { backgroundColor: Ink.text }]}>
              <Ionicons name={sensitive ? 'eye-off' : 'eye-off-outline'} size={19} color={sensitive ? Ink.white : Ink.text} />
              {!ghost && <T as="label" color={sensitive ? Ink.white : Ink.text} style={{ fontSize: 15 }}>Sensitive</T>}
            </Pressable>
          )}
          <View style={{ flex: 1 }} />
          {text.length > 400 && <T as="small" color={text.length >= 500 ? Ink.danger : Ink.muted} style={{ paddingRight: 8 }}>{500 - text.length}</T>}
        </View>
      </KeyboardAvoidingView>
      <Confirm open={leaving} title="Leave this post?" text="What you wrote will be lost." action="Leave" onYes={() => { setLeaving(false); goBack(); }} onNo={() => setLeaving(false)} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 58, paddingLeft: 6, paddingRight: 14 },
  post: { minHeight: 42, minWidth: 84, paddingHorizontal: 20 },
  body: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20, gap: 16 },
  words: { flex: 1, minHeight: 44, paddingTop: 9, paddingBottom: 6, paddingHorizontal: 0, textAlignVertical: 'top', fontFamily: Font.regular, fontSize: 20, lineHeight: 27, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
  photo: { width: '100%', borderRadius: 22, backgroundColor: Ink.wash },
  refused: { flexDirection: 'row', gap: 11, padding: 15, borderRadius: 22, backgroundColor: '#1D1B21' },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, paddingHorizontal: 14, marginLeft: 4, borderRadius: 21, backgroundColor: '#211F27' },
  ghost: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minWidth: 44, minHeight: 42, borderRadius: 21, paddingHorizontal: 9 },
  drop: { position: 'absolute', top: 8, right: 8 },
  choices: { flexGrow: 0, maxHeight: 320, marginHorizontal: 12, marginBottom: 8, borderRadius: 24, backgroundColor: '#1D1B21' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 58, paddingHorizontal: 8 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: '#25232B' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 52, paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: '#25232B' },
});
