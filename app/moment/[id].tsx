import Pic, { sized } from '../../components/Pic';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Image, Platform, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Backdrop, Button, Cover, Face, nightGlass as glass, goBack, IconButton, T, night } from '../../components/ui';
import Soundtrack from '../../components/Soundtrack';
import { Font, Night as Ink } from '../../constants/theme';
import { addMomentPhoto, getCircleDetails, getMoment, inviteLinkFor, likeMomentPhoto, Moment, MomentPhoto, removeMomentPhoto } from '../../data/api';
import { editPhoto } from '../../lib/photoEditor';
import { startPost } from '../../lib/startPhoto';
import { canMakeVideo, makeStoryVideo } from '../../lib/storyVideo';
import { useToast } from '../../providers/ToastProvider';

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '');

function MomentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [moment, setMoment] = useState<Moment | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => getMoment(id).then((m) => { setMoment(m); setFailed(false); }).catch(() => setFailed(true)), [id]);
  useEffect(() => { load(); }, [load]);

  if (!moment) {
    return (
      <View style={[s.page, { alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 }]}>
        {failed ? <><T as="heading">Could not open this</T><Button label="Try again" onPress={load} /><Button label="Go back" kind="glass" onPress={goBack} /></> : <ActivityIndicator color={Ink.text} />}
      </View>
    );
  }
  return moment.phase === 'revealed' && moment.photos.length > 0 ? <Story moment={moment} reload={load} /> : <SharedCamera moment={moment} reload={load} />;
}

// ── On the day ───────────────────────────────────────────────────────────────

function useCountdown(iso: string | undefined, onDone: () => void) {
  const [now, setNow] = useState(Date.now());
  const done = useRef(false);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = iso ? Date.parse(iso) - now : 0;
  useEffect(() => { if (iso && left <= 0 && !done.current) { done.current = true; setTimeout(onDone, 800); } }, [left, iso]);
  const pad = (n: number) => String(Math.max(0, n)).padStart(2, '0');
  return `${pad(Math.floor(left / 3600000))}:${pad(Math.floor(left / 60000) % 60)}:${pad(Math.floor(left / 1000) % 60)}`;
}

function SharedCamera({ moment, reload }: { moment: Moment; reload: () => void }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [sending, setSending] = useState(0);
  const open = moment.phase === 'open';
  const left = moment.maxEach - moment.photos.length;
  const countdown = useCountdown(open ? moment.revealsAt : undefined, reload);
  useEffect(() => {
    const timer = setInterval(reload, 20000);
    const back = AppState.addEventListener('change', (state) => { if (state === 'active') reload(); });
    return () => { clearInterval(timer); back.remove(); };
  }, [reload]);

  async function add(from: 'camera' | 'library') {
    const permission = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true };
    if (!permission.granted) return toast.show('Allow camera access in your settings first.', 'error');
    const result = from === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: true, selectionLimit: left });
    if (result.canceled) return;
    const picked = result.assets.slice(0, left);
    setSending(picked.length);
    for (const asset of picked) {
      try { await addMomentPhoto(moment.id, moment.circleId, asset.uri, asset.mimeType); }
      catch (e: any) { toast.show(e?.message ?? 'A photo was not added. Try again.', 'error'); break; }
      finally { setSending((n) => n - 1); }
    }
    setSending(0);
    reload();
  }
  async function remove(photo: MomentPhoto) {
    try { await removeMomentPhoto(photo.id); reload(); }
    catch (e: any) { toast.show(e?.message ?? 'Could not remove it. Try again.', 'error'); }
  }

  return (
    <View style={s.page}>
      <Backdrop circle={moment.photos[0] ? { coverUri: moment.photos[0].url } : { gradientIndex: 1 }} dim={0.4} />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 30, paddingHorizontal: 18, gap: 20, flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <IconButton icon="close" label="Close" size={22} back={Ink.glass} onPress={goBack} />
        <View style={{ alignItems: 'center', gap: 6 }}>
          <T as="title" style={{ textAlign: 'center', fontSize: 36, lineHeight: 39 }}>{moment.title}</T>
          <T color={Ink.soft}>{moment.circleName}</T>
        </View>
        {!open ? (
          <View style={[s.card, glass, { alignItems: 'center' }]}>
            <Ionicons name="lock-closed-outline" size={30} color={Ink.text} />
            <T as="heading" style={{ textAlign: 'center' }}>{moment.phase === 'waiting' ? 'The camera is not open yet' : 'No photos came out of this one'}</T>
            <T color={Ink.soft} style={{ textAlign: 'center' }}>
              {moment.phase !== 'waiting' ? 'Next time, take a few on the day.' : moment.going < moment.needed ? `${moment.needed - moment.going} more needed, then it opens on ${day(moment.startsAt)}.` : `It opens on ${day(moment.startsAt)}.`}
            </T>
          </View>
        ) : (
          <>
            <View style={[s.card, glass, { alignItems: 'center', gap: 2 }]}>
              <T color={Ink.soft}>Everyone sees the photos in</T>
              <T as="title" accessibilityLabel="Time until the reveal" style={{ fontSize: 50, lineHeight: 58, fontVariant: ['tabular-nums'] }}>{countdown}</T>
              <T as="label">{moment.photoCount === 0 ? 'Nobody has added one yet' : `${moment.photoCount} sealed ${moment.photoCount === 1 ? 'photo' : 'photos'} from ${moment.peopleCount} ${moment.peopleCount === 1 ? 'person' : 'people'}`}</T>
            </View>
            {/* Everyone else's photos, sealed: you can count them, not see them. */}
            <View style={s.wall}>
              {moment.photos.map((p) => (
                <View key={p.id} style={s.print}>
                  <Pic uri={p.url} size="s" style={StyleSheet.absoluteFill} />
                  <View style={{ position: 'absolute', top: 4, right: 4 }}><IconButton icon="close" label="Remove your photo" size={16} back="rgba(10,8,14,0.55)" onPress={() => remove(p)} /></View>
                </View>
              ))}
              {Array.from({ length: Math.min(30, moment.photoCount - moment.photos.length) }, (_, i) => (
                <View key={i} style={[s.print, glass, { alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="lock-closed" size={20} color={Ink.soft} /></View>
              ))}
              {Array.from({ length: sending }, (_, i) => <View key={`s${i}`} style={[s.print, glass, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator color={Ink.text} /></View>)}
            </View>
            <View style={{ flex: 1 }} />
            <View style={{ alignItems: 'center', gap: 12 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Take a photo" disabled={left <= 0 || sending > 0} onPress={() => add('camera')} style={({ pressed }) => [s.shutter, (pressed || left <= 0 || sending > 0) && { opacity: 0.6 }]}>
                <View style={s.shutterIn}><Ionicons name="camera" size={30} color={Ink.white} /></View>
              </Pressable>
              <T as="small" color={Ink.soft}>{left > 0 ? `${left} of your ${moment.maxEach} left` : 'You have used all your photos'}</T>
              {left > 0 && <Button label="Add from your photos" kind="glass" disabled={sending > 0} onPress={() => add('library')} />}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

// ── The next morning ─────────────────────────────────────────────────────────

const SLIDE_MS = 4200;

function Story({ moment, reload }: { moment: Moment; reload: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const toast = useToast();
  const [photos, setPhotos] = useState(moment.photos);
  const [at, setAt] = useState(-1); // -1 is the title, photos.length is the end
  const [paused, setPaused] = useState(false);
  const [making, setMaking] = useState<number | null>(null);
  const [video, setVideo] = useState<{ file: File; invite: string } | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const value = useRef(0);
  useEffect(() => { const sub = progress.addListener(({ value: v }) => { value.current = v; }); return () => progress.removeListener(sub); }, [progress]);
  const total = photos.length + 1;
  const ended = at >= photos.length;

  useEffect(() => { progress.setValue(0); value.current = 0; }, [at, progress]);
  useEffect(() => {
    if (ended) return;
    if (paused) { progress.stopAnimation(); return; }
    const run = Animated.timing(progress, { toValue: 1, duration: SLIDE_MS * (1 - value.current), useNativeDriver: false, easing: (x) => x });
    run.start(({ finished }) => { if (finished) setAt((n) => n + 1); });
    return () => run.stop();
  }, [at, paused, ended, progress]);
  // Have the next picture ready before its turn.
  useEffect(() => { const next = photos[at + 1]; if (next) Image.prefetch(sized(next.url, 'm')).catch(() => {}); }, [at, photos]);

  async function like(photo: MomentPhoto) {
    const liked = !photo.liked;
    const flip = (on: boolean) => setPhotos((list) => list.map((p) => (p.id === photo.id ? { ...p, liked: on, likes: p.likes + (on ? 1 : -1) } : p)));
    flip(liked);
    try { await likeMomentPhoto(photo.id, liked); } catch { flip(!liked); }
  }
  // The finished picture goes to a new post for this circle, where they can still change who sees it.
  async function makeFrame(first?: MomentPhoto) {
    setPaused(true);
    const best = first ? [first] : [...photos].sort((a, b) => b.likes - a.likes).slice(0, 6);
    const done = await editPhoto(best.map((p) => p.url), { circle: moment.circleName, title: moment.title, place: moment.location, when: moment.startsAt,
      time: moment.startsAt && new Date(moment.startsAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) }, 'frames');
    setPaused(false);
    if (!done) return;
    startPost({ circle: moment.circleId, photo: done as ImagePicker.ImagePickerAsset });
  }
  async function makeVideo() {
    const invite = await getCircleDetails(moment.circleId).then((c) => (c.inviteToken ? inviteLinkFor(c.inviteToken) : '')).catch(() => '');
    if (!canMakeVideo) {
      Share.share({ message: `${moment.title} with ${moment.circleName}. Join us on Choomi: ${invite}` }).catch(() => {});
      return;
    }
    setMaking(0);
    try {
      const best = [...photos].sort((a, b) => b.likes - a.likes).slice(0, 12).sort((a, b) => a.at.localeCompare(b.at));
      const file = await makeStoryVideo({ title: moment.title, circle: moment.circleName, date: day(moment.startsAt), photos: best.map((p) => ({ url: p.url, name: p.name.split(' ')[0] })) }, setMaking);
      setVideo({ file, invite });
    } catch { toast.show('Could not make the video on this browser.', 'error'); } finally { setMaking(null); }
  }
  function saveVideo() {
    if (!video) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(video.file); link.download = video.file.name; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    toast.show('Video saved to your downloads', 'success');
  }
  // Phones only open their share menu straight from a tap, and making the video takes longer than that lasts.
  // So the finished video is kept, and sending it is its own tap with nothing to wait for first.
  async function sendVideo() {
    if (!video) return;
    const nav = navigator as any;
    if (!nav.canShare?.({ files: [video.file] })) { saveVideo(); return; }
    try { await nav.share({ files: [video.file], text: video.invite ? `Join us on Choomi: ${video.invite}` : undefined }); }
    catch (e: any) { if (e?.name !== 'AbortError') toast.show('Your phone would not share it. Save it, then send it from your gallery.', 'error'); }
  }

  const photo = at >= 0 && !ended ? photos[at] : null;
  const zoom = progress.interpolate({ inputRange: [0, 1], outputRange: at % 2 ? [1.12, 1.02] : [1.02, 1.12] });
  const people = [...new Map(photos.map((p) => [p.userId, p.face])).values()];

  if (ended) {
    const top = [...photos].sort((a, b) => b.likes - a.likes)[0];
    return (
      <View style={s.page}>
        <Backdrop circle={{ coverUri: top.url }} dim={0.4} />
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 18, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <IconButton icon="close" label="Close" size={22} back={Ink.glass} onPress={goBack} />
          <View style={{ alignItems: 'center', gap: 4 }}>
            <T as="title" style={{ textAlign: 'center' }}>{moment.title}</T>
            <T color={Ink.soft} style={{ textAlign: 'center' }}>{photos.length} {photos.length === 1 ? 'photo' : 'photos'} from {people.length} {people.length === 1 ? 'person' : 'people'}, {day(moment.startsAt)}</T>
          </View>
          {video ? (
            <>
              <T as="label" style={{ textAlign: 'center' }}>Your video is ready</T>
              <Button label="Send video" icon="share-outline" onPress={sendVideo} />
              <Button label="Save to phone" kind="glass" icon="download-outline" onPress={saveVideo} />
            </>
          ) : (
            <Button label={making === null ? (canMakeVideo ? 'Make a video' : 'Share') : `Making your video, ${Math.round(making * 100)}%`} icon={canMakeVideo ? 'film-outline' : 'share-outline'} disabled={making !== null} onPress={makeVideo} />
          )}
          <Button label="Make a frame" kind="glass" icon="color-wand-outline" disabled={making !== null} onPress={() => makeFrame()} />
          <Button label="Watch again" kind="glass" icon="refresh" disabled={making !== null} onPress={() => { reload(); setAt(-1); }} />
          {moment.songs.length > 0 && <View style={[s.card, glass]}><Soundtrack planId={moment.id} songs={moment.songs} /></View>}
          <View style={s.wall}>
            {photos.map((p, i) => (
              <Pressable key={p.id} accessibilityRole="imagebutton" accessibilityLabel={`Photo from ${p.name}`} disabled={making !== null} onPress={() => { setPaused(false); setAt(i); }} style={s.print}>
                <Pic uri={p.url} size="s" style={StyleSheet.absoluteFill} />
                {p.likes > 0 && <View style={s.likes}><Ionicons name="heart" size={12} color={Ink.text} /><T as="small" color={Ink.text} style={{ fontSize: 13 }}>{p.likes}</T></View>}
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[s.page, { overflow: 'hidden' }]}>
      {photo ? (
        <>
          <Backdrop circle={{ coverUri: photo.url }} dim={0.25} />
          <Animated.Image source={{ uri: sized(photo.url, 'm') }} resizeMode={width > 700 ? 'contain' : 'cover'} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', transform: [{ scale: zoom }] }]} />
        </>
      ) : <Cover circle={{ coverUri: photos[0].url }} blur={30} />}
      <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0.6)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0.7)']} locations={[0, 0.22, 0.65, 1]} style={StyleSheet.absoluteFill} />
      {/* Tap the left third to go back, the rest to go on. Hold to stay. */}
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous" style={{ flex: 1 }} onPress={() => setAt((n) => Math.max(-1, n - 1))} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Next" style={{ flex: 2 }} onPress={() => setAt((n) => n + 1)} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} />
      </View>
      <View pointerEvents="box-none" style={{ paddingTop: insets.top + 10, paddingHorizontal: 12, gap: 10 }}>
        <View pointerEvents="none" style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={s.bar}>
              <Animated.View style={[s.barFill, { width: i - 1 < at ? '100%' : i - 1 > at ? '0%' : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
            </View>
          ))}
        </View>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {photo && <><Face face={photo.face} size={36} /><T as="label" style={{ flex: 1, fontFamily: Font.strong }}>{photo.name.split(' ')[0]}</T></>}
          {!photo && <View style={{ flex: 1 }} />}
          <IconButton icon="close" label="Close" size={22} back="rgba(10,8,14,0.4)" onPress={goBack} />
        </View>
      </View>
      {photo ? (
        <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'flex-end', padding: 18, paddingBottom: insets.bottom + 22, gap: 10 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Frame this photo" onPress={() => makeFrame(photo)} style={[s.heart, glass]}><Ionicons name="color-wand-outline" size={24} color={Ink.text} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={photo.liked ? 'Unlike' : 'Like'} onPress={() => like(photo)} style={[s.heart, glass, photo.liked && { backgroundColor: Ink.text }]}>
            <Ionicons name={photo.liked ? 'heart' : 'heart-outline'} size={26} color={photo.liked ? '#E0322A' : Ink.text} />
            {photo.likes > 0 && <T as="label" color={photo.liked ? Ink.white : Ink.text}>{photo.likes}</T>}
          </Pressable>
        </View>
      ) : (
        <View pointerEvents="none" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 }}>
          <View style={{ flexDirection: 'row' }}>{people.slice(0, 6).map((face, i) => <View key={i} style={{ marginLeft: i ? -14 : 0 }}><Face face={face} size={58} edge={Ink.text} /></View>)}</View>
          <T as="title" style={{ fontSize: 46, lineHeight: 49, letterSpacing: -1.8, textAlign: 'center' }}>{moment.title}</T>
          <T as="label" style={{ textAlign: 'center' }}>{moment.circleName}</T>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>{day(moment.startsAt)}</T>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: Ink.white, ...(Platform.OS === 'web' ? { userSelect: 'none' } as any : null) },
  card: { borderRadius: 30, padding: 20, gap: 10 },
  wall: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  print: { width: '31.6%', aspectRatio: 0.8, borderRadius: 18, overflow: 'hidden', backgroundColor: Ink.raised },
  shutter: { width: 88, height: 88, borderRadius: 44, borderWidth: 4, borderColor: Ink.text, padding: 5 },
  shutterIn: { flex: 1, borderRadius: 40, backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  barFill: { height: 3, backgroundColor: Ink.text },
  heart: { flexDirection: 'row', alignItems: 'center', gap: 7, minWidth: 56, height: 56, borderRadius: 28, paddingHorizontal: 15, justifyContent: 'center' },
  likes: { position: 'absolute', left: 7, bottom: 7, flexDirection: 'row', alignItems: 'center', gap: 4, height: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: 'rgba(10,8,14,0.6)' },
});

export default night(MomentScreen);
