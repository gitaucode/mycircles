import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Player, { playsHere } from '../components/Player';
import { openLink } from '../components/LinkCard';
import { Backdrop, Button, Face, nightGlass as glass, goBack, IconButton, T, night } from '../components/ui';
import { Font, Night as Ink } from '../constants/theme';
import { getWatch, postMessage, reactTo, WatchItem } from '../data/api';
import { useAuth } from '../contexts/AuthContext';
import { ago } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

// One video, full height. Only the one you are on is loaded, to go easy on data and on TikTok's limits.
function Video({ item, height, live, sound, onSound, me }: { item: WatchItem; height: number; live: boolean; sound: boolean; onSound: () => void; me?: string }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [reactions, setReactions] = useState(item.reactions);
  const loved = reactions.find((r) => r.emoji === '❤️')?.userIds ?? [];
  const mine = Boolean(me && loved.includes(me));
  async function love() {
    try { setReactions((await reactTo(item.id, mine ? null : '❤️')).reactions); }
    catch (e: any) { toast.show(e?.message ?? 'Could not react. Try again.', 'error'); }
  }
  async function send() {
    if (!text.trim()) return;
    setBusy(true);
    try { await postMessage(item.circleId, { type: 'text', text: text.trim(), replyTo: item.id }); setText(''); toast.show(`Sent to ${item.circleName}`, 'success'); }
    catch (e: any) { toast.show(e?.message ?? 'Not sent. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <View style={[{ height }, snapChild]}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }}>
        {live && playsHere ? (
          <View style={item.link.shape === 'tall' ? { height: '100%', width: '100%', maxWidth: (height - 90) * 0.62 } : { width: '100%', maxWidth: 900, aspectRatio: 16 / 9 }}>
            <Player link={item.link} auto fill sound={sound} />
          </View>
        ) : <Ionicons name={item.link.service === 'tiktok' ? 'logo-tiktok' : 'logo-youtube'} size={54} color="rgba(255,255,255,0.25)" />}
        {/* The players keep every touch for themselves, so this sheet of glass lets you swipe on and tap for sound. */}
        <Pressable accessibilityRole="button" accessibilityLabel={!playsHere ? 'Open the video' : sound ? 'Turn sound off' : 'Turn sound on'} onPress={playsHere ? onSound : () => openLink(item.link.url)} style={StyleSheet.absoluteFill} />
        {live && playsHere && <View pointerEvents="none" style={[s.sound, { top: insets.top + 66 }]}><Ionicons name={sound ? 'volume-high' : 'volume-mute'} size={18} color={Ink.text} />{!sound && <T as="small" color={Ink.text}>Tap for sound</T>}</View>}
      </View>
      <View style={[s.foot, { paddingBottom: insets.bottom + 10 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
          <Face face={item.from.face} size={40} />
          <View style={{ flex: 1 }}>
            <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{item.from.id === me ? 'You' : item.from.name.split(' ')[0]} shared this</T>
            <T as="small" color={Ink.soft} numberOfLines={1}>{item.text ? item.text : `${item.circleName}, ${ago(item.at)}`}</T>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={mine ? 'Unlike' : 'Like'} onPress={love} style={[s.love, glass]}>
            <Ionicons name={mine ? 'heart' : 'heart-outline'} size={22} color={mine ? '#FF5A50' : Ink.text} />{loved.length > 0 && <T as="label" style={{ fontSize: 14 }}>{loved.length}</T>}
          </Pressable>
          <IconButton icon="open-outline" label="Open it in its own app" size={20} onPress={() => openLink(item.link.url)} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel={`Reply in ${item.circleName}`} value={text} onChangeText={setText} onSubmitEditing={send} placeholder={`Reply in ${item.circleName}`} placeholderTextColor={Ink.soft} maxLength={1000} style={[s.input, glass]} />
          {text.trim() ? <IconButton icon="arrow-up" label="Send" color={Ink.white} back={Ink.text} disabled={busy} onPress={send} /> : null}
        </View>
      </View>
    </View>
  );
}

const snapParent = Platform.OS === 'web' ? ({ scrollSnapType: 'y mandatory', overscrollBehavior: 'contain' } as any) : null;
const snapChild = Platform.OS === 'web' ? ({ scrollSnapAlign: 'start', scrollSnapStop: 'always' } as any) : null;

function WatchScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const window = useWindowDimensions();
  const [height] = useState(window.height); // the keyboard must not resize the page under you
  const [items, setItems] = useState<WatchItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { url } = useLocalSearchParams<{ url?: string }>(); // the video they tapped comes first, then the rest
  const [at, setAt] = useState(0);
  const [sound, setSound] = useState(false);
  const load = useCallback(() => getWatch().then((v) => { const start = Math.max(0, v.findIndex((i) => i.link.url === url)); setItems([...v.slice(start), ...v.slice(0, start)]); setFailed(false); }).catch(() => setFailed(true)), [url]);
  useEffect(() => { load(); }, [load]);
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {items && items.length > 0 ? (
        <FlatList data={items} keyExtractor={(i) => i.id} pagingEnabled={Platform.OS !== 'web'} style={[{ height }, snapParent]} showsVerticalScrollIndicator={false} scrollEventThrottle={48}
          windowSize={3} getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          onScroll={(e) => { const now = Math.round(e.nativeEvent.contentOffset.y / height); if (now !== at) setAt(now); }}
          renderItem={({ item, index }) => <Video item={item} height={height} live={index === at} sound={sound} onSound={() => setSound(!sound)} me={user?.id} />} />
      ) : (
        <>
          <Backdrop circle={{ gradientIndex: 5 }} dim={0.4} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 34 }}>
            {failed ? <><T as="heading">Could not load videos</T><Button label="Try again" onPress={load} /></>
              : !items ? <ActivityIndicator color={Ink.text} />
                : <><T as="heading">Nothing to watch yet</T><T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>Paste a TikTok in any chat and it shows up here for that circle.</T><Button label="Go to chats" onPress={() => router.replace('/(tabs)/circles')} /></>}
          </View>
        </>
      )}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + 80 }} />
      <View style={{ position: 'absolute', top: insets.top + 10, left: 14 }}><IconButton icon="close" label="Close" size={22} back="rgba(10,8,14,0.5)" onPress={goBack} /></View>
    </View>
  );
}

const s = StyleSheet.create({
  foot: { backgroundColor: '#0F0E12', paddingHorizontal: 14, paddingTop: 12, gap: 10 },
  love: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, paddingHorizontal: 13, borderRadius: 22 },
  input: { flex: 1, height: 46, borderRadius: 23, paddingHorizontal: 17, fontFamily: Font.regular, fontSize: 16, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null) },
  sound: { position: 'absolute', right: 14, flexDirection: 'row', alignItems: 'center', gap: 7, height: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: 'rgba(10,8,14,0.6)' },
});

export default night(WatchScreen);
