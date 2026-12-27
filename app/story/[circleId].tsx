import { SongChip } from '../../components/Songs';
import { art, isOn, pause, play, resume, stop } from '../../lib/music';
import Pic, { ahead, sized } from '../../components/Pic';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { MeToo } from '../../components/FreeCard';
import { Action, ActionMenu, Button, Cover, Face, nightGlass as glass, goBack, IconButton, T, night } from '../../components/ui';
import { Font, glowOf, Night as Ink } from '../../constants/theme';
import { deleteStory, getStories, postMessage, seeStory, StoryItem } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useSafety } from '../../hooks/useSafety';
import { ago, soon } from '../../lib/ago';
import { useToast } from '../../providers/ToastProvider';

const STAY_MS = 6000;

// Everyone's day, one after another. One circle, one story.
function CircleStory() {
  const { circleId } = useLocalSearchParams<{ circleId: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const { circles } = useCircles();
  const [list, setList] = useState<StoryItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [menu, setMenu] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const value = useRef(0);
  const { actionsFor, safety } = useSafety(circleId, () => leave());

  // Tall photos fill the screen. Square, wide and framed ones are shown whole, so no words are cut off.
  const [whole, setWhole] = useState(false);
  const photoUri = list?.[Math.min(at, (list?.length ?? 1) - 1)]?.photoUri;
  useEffect(() => { let live = true; setWhole(false); if (photoUri) Image.getSize(sized(photoUri, 'm'), (w, h) => live && setWhole(w / h > 0.76), () => {}); return () => { live = false; }; }, [photoUri]);

  const load = useCallback(async (first?: boolean) => {
    try {
      const items = await getStories(circleId);
      setList(items); setFailed(false);
      if (first) setAt(Math.max(0, items.findIndex((i) => !i.seen)));
    } catch { setFailed(true); }
  }, [circleId]);
  useEffect(() => { load(true); }, [load]);
  useEffect(() => { const sub = progress.addListener(({ value: v }) => { value.current = v; }); return () => progress.removeListener(sub); }, [progress]);

  const leave = () => goBack();
  const count = list?.length ?? 0;
  const item = list?.[Math.min(at, count - 1)];
  const next = () => { if (at + 1 < count) setAt(at + 1); else leave(); };
  const still = held || typing || menu || sending || item?.kind === 'free'; // a question waits for an answer

  useEffect(() => { progress.setValue(0); value.current = 0; if (item && !item.seen) seeStory(item.id, circleId).catch(() => {}); }, [item?.id]);
  useEffect(() => {
    if (!item || still) { progress.stopAnimation(); return; }
    const run = Animated.timing(progress, { toValue: 1, duration: (item.song ? 15000 : STAY_MS) * (1 - value.current), useNativeDriver: false, easing: (x) => x });
    run.start(({ finished }) => { if (finished) next(); });
    return () => run.stop();
  }, [item?.id, still]);
  useEffect(() => { ahead((list ?? []).slice(at + 1, at + 4).map((x) => x.photoUri)); }, [at, list]);

  // The song comes on with its story and goes off with it. Holding a story pauses both.
  const song = item?.song, itemId = item?.id;
  useEffect(() => { if (!song) return; play(song, [], true); return () => { if (isOn(song)) stop(); }; }, [itemId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!song || !isOn(song)) return; if (held) pause(); else resume(); }, [held]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send() {
    const words = text.trim();
    if (!words || !item) return;
    setSending(true);
    try { await postMessage(circleId, { type: 'text', text: words, storyId: item.id }); setText(''); toast.show('Sent to the chat', 'success'); }
    catch (e: any) { toast.show(e?.message ?? 'Not sent. Try again.', 'error'); }
    finally { setSending(false); }
  }
  async function remove() {
    if (!item) return;
    try {
      await deleteStory(item.id);
      if (count <= 1) return leave();
      setAt(Math.max(0, Math.min(at, count - 2))); await load();
    } catch (e: any) { toast.show(e?.message ?? 'Not deleted. Try again.', 'error'); }
  }

  if (!item) {
    return (
      <View style={[s.page, { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 30 }]}>
        {failed ? <><T as="heading">Could not open this story</T><Button label="Try again" onPress={() => load(true)} /><Button label="Go back" kind="glass" onPress={leave} /></>
          : list ? <><T as="heading">This story has ended</T><Button label="Add the next one" onPress={() => router.replace({ pathname: '/modal/new-story', params: { circle: circleId } })} /><Button label="Go back" kind="glass" onPress={leave} /></>
            : <ActivityIndicator color={Ink.text} />}
      </View>
    );
  }
  const name = item.from.name.split(' ')[0];
  const actions: Action[] = item.mine ? [{ label: 'Delete', icon: 'trash-outline', danger: true, onPress: remove }] : actionsFor({ userId: item.from.id, name });
  return (
    <KeyboardAvoidingView style={s.page} behavior="padding">
      {item.photoUri ? (
        <>
          <Cover circle={{ coverUri: item.photoUri }} blur={30} />
          <Pic uri={item.photoUri} accessibilityLabel={`Photo from ${name}`} resizeMode={whole || width > 700 ? 'contain' : 'cover'} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />
        </>
      ) : <LinearGradient colors={glowOf(item.tone)} style={StyleSheet.absoluteFill} />}
      <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0.55)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0.7)']} locations={[0, 0.22, 0.6, 1]} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous" style={{ flex: 1 }} onPress={() => setAt(Math.max(0, at - 1))} onLongPress={() => setHeld(true)} onPressOut={() => setHeld(false)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Next" style={{ flex: 2 }} onPress={next} onLongPress={() => setHeld(true)} onPressOut={() => setHeld(false)} />
      </View>
      <View pointerEvents="box-none" style={{ paddingTop: insets.top + 10, paddingHorizontal: 12, gap: 10 }}>
        <View pointerEvents="none" style={{ flexDirection: 'row', gap: 4 }}>
          {list!.map((x, i) => (
            <View key={x.id} style={s.bar}><Animated.View style={[s.fill, { width: i < at ? '100%' : i > at ? '0%' : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} /></View>
          ))}
        </View>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Face face={item.from.face} size={40} />
          <View pointerEvents="none" style={{ flex: 1 }}>
            <T as="label" style={{ fontFamily: Font.strong }}>{item.mine ? 'You' : name}</T>
            <T as="small" color={Ink.soft}>{circles.find((c) => c.id === circleId)?.name ?? item.circleName}, {ago(item.at)}</T>
          </View>
          <IconButton icon="add" label="Add to this story" back={s.dark.backgroundColor} onPress={() => router.replace({ pathname: '/modal/new-story', params: { circle: circleId } })} />
          <IconButton icon="ellipsis-horizontal" label="More" size={20} back={s.dark.backgroundColor} onPress={() => setMenu(true)} />
          <IconButton icon="close" label="Close" size={22} back={s.dark.backgroundColor} onPress={leave} />
        </View>
      </View>
      {song && <View pointerEvents="box-none" style={{ paddingHorizontal: 12, paddingTop: 10, alignItems: 'flex-start' }}><SongChip song={song} /></View>}
      <View pointerEvents="box-none" style={s.middle}>
        {item.kind === 'free' ? (
          <View style={{ width: '100%', maxWidth: 420, gap: 22, alignItems: 'center' }}>
            <View pointerEvents="none" style={{ gap: 6 }}>
              <T as="title" style={s.big}>{item.mine ? "You're" : `${name} is`} free{item.text ? `: ${item.text}` : ''}</T>
              <T style={{ textAlign: 'center' }} color={Ink.soft}>{soon(item.free!.startsAt)}</T>
            </View>
            <MeToo story={item} onChange={() => load()} big />
          </View>
        ) : item.kind === 'text' ? (
          <View pointerEvents="none" style={{ alignItems: 'center', gap: 22 }}>
            {song && <Image source={{ uri: art(song, 600) }} accessibilityLabel={`Cover of ${song.title}`} style={{ width: 230, height: 230, borderRadius: 26 }} />}
            <T as="title" style={s.big}>{item.text ?? song?.title}</T>
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 14, gap: 14 }}>
        {item.kind === 'photo' && item.text ? <T pointerEvents="none" as="heading" style={{ textAlign: 'center' }}>{item.text}</T> : null}
        {item.mine ? (
          <T as="small" color={Ink.soft} style={{ textAlign: 'center', minHeight: 40 }}>
            {item.seenBy?.length ? `Seen by ${item.seenBy.map((n) => n.split(' ')[0]).slice(0, 6).join(', ')}${item.seenBy.length > 6 ? ` and ${item.seenBy.length - 6} more` : ''}` : 'Nobody has seen this yet'}
          </T>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel={`Reply to ${name}`} value={text} onChangeText={setText} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} onSubmitEditing={send}
              placeholder={`Reply to ${name} in the chat`} placeholderTextColor={Ink.soft} maxLength={1000} style={[s.input, glass]} />
            {(text.trim() || sending) ? <IconButton icon="arrow-up" label="Send" color={Ink.white} back={Ink.text} disabled={sending} onPress={send} /> : null}
          </View>
        )}
      </View>
      <ActionMenu title={item.mine ? 'Your story' : `${name}'s story`} actions={menu ? actions : null} onClose={() => setMenu(false)} />
      {safety}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: Ink.white, ...(Platform.OS === 'web' ? { userSelect: 'none' } as any : null) },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  fill: { height: 3, backgroundColor: Ink.text },
  dark: { backgroundColor: 'rgba(10,8,14,0.4)' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 26 },
  big: { fontSize: 36, lineHeight: 41, letterSpacing: -1.3, textAlign: 'center' },
  input: { flex: 1, height: 48, borderRadius: 24, paddingHorizontal: 18, fontFamily: Font.regular, fontSize: 16, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null) },
});

export default night(CircleStory);
