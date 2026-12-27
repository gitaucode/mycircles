import Pic from './Pic';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { GhostMark } from './Ghost';
import Veiled from './Veiled';
import { Face, T } from './ui';
import { Font, Ink } from '../constants/theme';
import { ApiError, getPost, PublicPost } from '../data/api';

// What the server writes when someone shares a post without adding words. The card says it better.
export const SHARED = 'Shared a post';
const seen = new Map<string, Promise<PublicPost | null>>();
function look(id: string) {
  let found = seen.get(id);
  if (!found) {
    found = getPost(id).then(({ post }) => (post.public ? post : null), (e) => { if (e instanceof ApiError && e.status === 404) return null; seen.delete(id); throw e; });
    seen.set(id, found);
    setTimeout(() => seen.delete(id), 60_000); // looked up again after a minute, so a deleted post does not linger
  }
  return found;
}

// A public post passed on to a circle. It is the post itself, not a copy: tapping it opens the one everybody sees.
// `known`: already in hand, so nothing is fetched.
export default function SharedPost({ id, wide, onHold, known }: { id: string; wide?: boolean; onHold?: () => void; known?: PublicPost | null }) {
  const [post, setPost] = useState<PublicPost | null | undefined>(known); // undefined: still loading, null: gone
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (known !== undefined) { setPost(known); return; } let live = true; look(id).then((p) => live && setPost(p), () => live && setFailed(true)); return () => { live = false; }; }, [id, known]);
  if (post === null) return <View style={[s.card, wide ? s.wide : s.chat, s.gone]}><T as="small" color={Ink.muted}>This post is not here any more</T></View>;
  const words = post?.text ?? post?.link?.title;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={post ? `Post from ${post.from.name}${words ? `: ${words}` : ''}. Open` : 'Shared post'} onPress={() => router.push(`/post/${id}`)} onLongPress={onHold}
      style={({ pressed }) => [s.card, wide ? s.wide : s.chat, pressed && { opacity: 0.85 }]}>
      <View style={s.head}>
        {post && <Face face={post.from.face} size={30} />}
        <T as="label" numberOfLines={1} style={{ flex: 1, fontFamily: Font.strong, fontSize: 15 }}>{post ? post.from.name : failed ? 'Tap to see the post' : ' '}</T>
        {post?.until ? <GhostMark until={post.until} /> : <Ionicons name="globe-outline" size={14} color={Ink.muted} />}
      </View>
      {words ? <T numberOfLines={post?.photoUri ? 2 : 5} style={{ paddingHorizontal: 13, paddingBottom: 12, fontSize: 16, lineHeight: 22 }}>{words}</T> : null}
      {post?.photoUri ? (() => {
        const ratio = wide ? 1.2 : 1, photo = <Pic uri={post.photoUri} resizeMode="cover" style={{ width: '100%', aspectRatio: ratio, backgroundColor: Ink.wash }} />;
        return post.sensitive && !post.mine ? <Veiled uri={post.photoUri} id={post.id} ratio={ratio}>{photo}</Veiled> : photo;
      })() : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden', backgroundColor: Ink.raised, borderWidth: 1, borderColor: Ink.line },
  wide: { marginHorizontal: 16 },
  chat: { width: 248 },
  gone: { padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, paddingBottom: 9 },
});
