import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Cover, Face, glass, IconButton, T } from './ui';
import LinkCard from './LinkCard';
import { Font, Ink } from '../constants/theme';
import { FeedItem, Reaction, reactTo } from '../data/api';
import { ago } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

const QUICK = ['❤️', '😂', '🔥', '😮'];
export const replyTo = (circleId: string, id: string) => router.push({ pathname: '/circle/[id]/chat', params: { id: circleId, reply: id } });

// The same reactions as in the chat, so a laugh on Home shows up there too.
export function Reactions({ id, start, me, circleId }: { id: string; start: Reaction[]; me?: string; circleId: string }) {
  const toast = useToast();
  const [list, setList] = useState(start);
  const [open, setOpen] = useState(false);
  useEffect(() => { setList(start); }, [JSON.stringify(start)]);
  async function react(emoji: string) {
    const mine = list.find((r) => r.emoji === emoji)?.userIds.includes(me ?? '');
    setOpen(false);
    try { setList((await reactTo(id, mine ? null : emoji)).reactions); }
    catch (e: any) { toast.show(e?.message ?? 'Could not react. Try again.', 'error'); }
  }
  const shown = open ? [...new Set([...list.map((r) => r.emoji), ...QUICK])] : list.map((r) => r.emoji);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {shown.map((emoji) => {
          const who = list.find((r) => r.emoji === emoji)?.userIds ?? [];
          const mine = Boolean(me && who.includes(me));
          return (
            <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`React ${emoji}${who.length ? `, ${who.length}` : ''}`} onPress={() => react(emoji)} style={[s.chip, mine && { borderColor: Ink.text }]}>
              <T style={{ fontSize: 17, lineHeight: 22 }}>{emoji}</T>{who.length > 0 && <T as="small" color={Ink.text}>{who.length}</T>}
            </Pressable>
          );
        })}
        {!open && <IconButton icon="happy-outline" label="React" size={23} onPress={() => setOpen(true)} />}
      </View>
      <Pressable accessibilityRole="button" onPress={() => replyTo(circleId, id)} style={s.reply}>
        <Ionicons name="arrow-undo-outline" size={18} color={Ink.text} /><T as="label" style={{ fontSize: 15 }}>Reply</T>
      </Pressable>
    </View>
  );
}

export default function FeedCard({ item, me }: { item: FeedItem; me?: string }) {
  if (item.kind === 'moment') {
    const [a, ...rest] = item.covers;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Watch ${item.title}`} onPress={() => router.push(`/moment/${item.id}`)} style={({ pressed }) => [s.moment, pressed && { opacity: 0.9 }]}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 3 }}>
          <View style={{ flex: 2 }}><Cover circle={{ coverUri: a }} /></View>
          {rest.length > 0 && <View style={{ flex: 1, gap: 3 }}>{rest.map((uri) => <View key={uri} style={{ flex: 1 }}><Cover circle={{ coverUri: uri }} /></View>)}</View>}
        </View>
        <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.9)']} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
        <View style={s.words}>
          <View style={{ flex: 1 }}>
            <T as="title" numberOfLines={2} style={{ fontSize: 28, lineHeight: 31 }}>{item.title}</T>
            <T color={Ink.soft}>{item.circleName}, {item.photoCount} {item.photoCount === 1 ? 'photo' : 'photos'}</T>
          </View>
          <View style={s.play}><Ionicons name="play" size={24} color={Ink.white} style={{ marginLeft: 3 }} /></View>
        </View>
      </Pressable>
    );
  }
  return (
    <View style={[s.card, glass]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${item.circleName}`} onPress={() => router.push(`/circle/${item.circleId}/chat`)} style={s.head}>
        <Face face={item.from.face} size={40} />
        <View style={{ flex: 1 }}>
          <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{item.from.id === me ? 'You' : item.from.name.split(' ')[0]}</T>
          <T as="small" color={Ink.soft} numberOfLines={1}>{item.circleName}, {ago(item.at)}</T>
        </View>
      </Pressable>
      {item.text ? <T style={[{ paddingHorizontal: 6 }, item.kind === 'text' && item.text.length < 120 && s.loud]}>{item.text}</T> : null}
      {item.photoUri ? <Image source={{ uri: item.photoUri }} accessibilityLabel={`Photo from ${item.from.name}`} style={s.photo} resizeMode="cover" /> : null}
      {item.url ? <LinkCard url={item.url} known={item.link} wide /> : null}
      <Reactions id={item.id} start={item.reactions} me={me} circleId={item.circleId} />
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 30, padding: 12, gap: 11 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 4, paddingTop: 2 },
  loud: { fontFamily: Font.medium, fontSize: 23, lineHeight: 30, letterSpacing: -0.5, paddingVertical: 6 },
  photo: { width: '100%', aspectRatio: 0.9, borderRadius: 20, backgroundColor: Ink.wash },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: Ink.glass, borderWidth: 1, borderColor: 'transparent' },
  reply: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 10, alignSelf: 'flex-start' },
  moment: { borderRadius: 34, overflow: 'hidden', aspectRatio: 0.95, backgroundColor: Ink.wash, borderWidth: 1, borderColor: Ink.glassEdge },
  words: { position: 'absolute', left: 20, right: 18, bottom: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  play: { width: 54, height: 54, borderRadius: 27, backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
});
