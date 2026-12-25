import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Action, ActionMenu, Cover, Face, IconButton, T } from './ui';
import LinkCard from './LinkCard';
import { Font, Ink } from '../constants/theme';
import { deleteMessage, FeedItem, Reaction, reactTo } from '../data/api';
import { useCircles } from '../hooks/useCircles';
import { useSafety } from '../hooks/useSafety';
import { ago } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

const HEART = '❤️';
const QUICK = [HEART, '😂', '🔥', '😮', '😢', '👍'];
const openReply = (circleId: string, id: string) => router.push({ pathname: '/circle/[id]/chat', params: { id: circleId, reply: id } });

// Shown at its own shape, within reason, so nobody's head is cut off.
function Photo({ uri, label }: { uri: string; label: string }) {
  const [ratio, setRatio] = useState(1);
  useEffect(() => { Image.getSize(uri, (w, h) => w && h && setRatio(Math.min(1.6, Math.max(0.8, w / h))), () => {}); }, [uri]);
  return <Image source={{ uri }} accessibilityLabel={label} resizeMode="cover" style={{ width: '100%', aspectRatio: ratio, backgroundColor: Ink.wash }} />;
}

// Tap the heart to love it, hold it for the others. The same reactions as in the chat.
function Actions({ id, circleId, start, replies, me }: { id: string; circleId: string; start: Reaction[]; replies: number; me?: string }) {
  const toast = useToast();
  const [list, setList] = useState(start);
  const [open, setOpen] = useState(false);
  useEffect(() => { setList(start); }, [JSON.stringify(start)]);
  const mine = list.find((r) => me && r.userIds.includes(me))?.emoji;
  const total = list.reduce((sum, r) => sum + r.userIds.length, 0);
  const rest = list.map((r) => r.emoji).filter((e) => e !== (mine ?? HEART)).slice(0, 3);
  async function react(emoji: string) {
    setOpen(false);
    try { setList((await reactTo(id, mine === emoji ? null : emoji)).reactions); }
    catch (e: any) { toast.show(e?.message ?? 'Could not react. Try again.', 'error'); }
  }
  return (
    <View>
      {open && (
        <View style={s.picker}>
          {QUICK.map((emoji) => (
            <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`React ${emoji}`} onPress={() => react(emoji)} style={[s.emoji, mine === emoji && { backgroundColor: '#3A3742' }]}>
              <T style={{ fontSize: 25, lineHeight: 32 }}>{emoji}</T>
            </Pressable>
          ))}
        </View>
      )}
      <View style={s.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${mine ? 'Unlike' : 'Like'}${total ? `, ${total}` : ''}`} accessibilityHint="Hold for more reactions" onPress={() => (open ? setOpen(false) : react(mine ?? HEART))} onLongPress={() => setOpen(true)} style={s.action}>
          {mine && mine !== HEART ? <T style={{ fontSize: 22, lineHeight: 28 }}>{mine}</T> : <Ionicons name={mine ? 'heart' : 'heart-outline'} size={26} color={mine ? Ink.accent : Ink.text} />}
          {rest.length > 0 && <T style={{ fontSize: 15, lineHeight: 21, letterSpacing: -2 }}>{rest.join('')} </T>}
          {total > 0 && <T as="label" color={Ink.muted} style={{ fontSize: 14 }}>{total}</T>}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Reply${replies ? `, ${replies}` : ''}`} onPress={() => openReply(circleId, id)} style={s.action}>
          <Ionicons name="chatbubble-outline" size={23} color={Ink.text} />
          {replies > 0 && <T as="label" color={Ink.muted} style={{ fontSize: 14 }}>{replies}</T>}
        </Pressable>
        <View style={{ flex: 1 }} />
        <IconButton icon="add-circle-outline" label="More reactions" size={23} color={Ink.muted} onPress={() => setOpen(!open)} />
      </View>
    </View>
  );
}

export default function FeedCard({ item, me, onGone }: { item: FeedItem; me?: string; onGone: () => void }) {
  const toast = useToast();
  const { circles } = useCircles();
  const [menu, setMenu] = useState(false);
  const { actionsFor, safety } = useSafety(item.circleId, onGone);

  if (item.kind === 'moment') {
    const [first, ...rest] = item.covers;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Watch ${item.title}`} onPress={() => router.push(`/moment/${item.id}`)} style={({ pressed }) => [s.post, pressed && { opacity: 0.85 }]}>
        <View style={s.head}>
          <View style={s.circle}><Cover circle={circles.find((c) => c.id === item.circleId)} /></View>
          <View style={{ flex: 1 }}>
            <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{item.title}</T>
            <T as="small" color={Ink.muted} numberOfLines={1}>{item.circleName}, {ago(item.at)}</T>
          </View>
        </View>
        <View style={{ aspectRatio: 1.1, flexDirection: 'row', gap: 3 }}>
          <View style={{ flex: 2 }}><Cover circle={{ coverUri: first }} /></View>
          {rest.length > 0 && <View style={{ flex: 1, gap: 3 }}>{rest.map((uri) => <View key={uri} style={{ flex: 1 }}><Cover circle={{ coverUri: uri }} /></View>)}</View>}
          <View style={s.play}><Ionicons name="play" size={26} color={Ink.white} style={{ marginLeft: 3 }} /></View>
        </View>
        <T as="small" color={Ink.muted} style={{ paddingHorizontal: 16 }}>Tap to watch all {item.photoCount} {item.photoCount === 1 ? 'photo' : 'photos'}</T>
      </Pressable>
    );
  }

  const name = item.from.name.split(' ')[0], own = item.from.id === me;
  async function remove() {
    try { await deleteMessage(item.id); onGone(); toast.show('Deleted', 'success'); }
    catch (e: any) { toast.show(e?.message ?? 'Not deleted. Try again.', 'error'); }
  }
  const actions: Action[] = [
    { label: `Open ${item.circleName}`, icon: 'chatbubbles-outline', onPress: () => router.push(`/circle/${item.circleId}/chat`) },
    ...(own ? [{ label: 'Delete for everyone', icon: 'trash-outline' as const, danger: true, onPress: remove }] : actionsFor({ userId: item.from.id, name, messageId: item.id })),
  ];
  return (
    <View style={s.post}>
      <View style={s.head}>
        <Face face={item.from.face} size={42} />
        <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.circleName}`} onPress={() => router.push(`/circle/${item.circleId}/chat`)} style={{ flex: 1 }}>
          <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{own ? 'You' : name}</T>
          <T as="small" color={Ink.muted} numberOfLines={1}>{item.circleName}, {ago(item.at)}</T>
        </Pressable>
        <IconButton icon="ellipsis-vertical" label={`More about ${own ? 'your' : `${name}'s`} post`} size={19} color={Ink.muted} onPress={() => setMenu(true)} />
      </View>
      {item.text ? <T style={s.words}>{item.text}</T> : null}
      {item.photoUri ? <Photo uri={item.photoUri} label={`Photo from ${item.from.name}`} /> : null}
      {item.url ? <LinkCard url={item.url} known={item.link} wide /> : null}
      <Actions id={item.id} circleId={item.circleId} start={item.reactions} replies={item.replies} me={me} />
      <ActionMenu title={own ? 'Your post' : `${name}'s post`} actions={menu ? actions : null} onClose={() => setMenu(false)} />
      {safety}
    </View>
  );
}

const s = StyleSheet.create({
  post: { borderTopWidth: 1, borderTopColor: '#25232B', paddingTop: 13, paddingBottom: 7, gap: 11 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingLeft: 16, paddingRight: 6 },
  circle: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden' },
  words: { fontSize: 17, lineHeight: 24, paddingHorizontal: 16 },
  actions: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 6 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 48, paddingHorizontal: 8 },
  picker: { flexDirection: 'row', alignSelf: 'flex-start', marginLeft: 12, padding: 4, borderRadius: 28, backgroundColor: '#211F27' },
  emoji: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', right: 16, bottom: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
});
