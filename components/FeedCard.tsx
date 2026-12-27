import Pic, { sized } from './Pic';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Action, ActionMenu, Cover, Face, IconButton, T } from './ui';
import Ghost, { GhostMark } from './Ghost';
import LinkCard from './LinkCard';
import SharedPost, { SHARED } from './SharedPost';
import ShareSheet from './ShareSheet';
import Veiled from './Veiled';
import { Font, Ink } from '../constants/theme';
import { deleteMessage, deletePublicPost, FeedItem, PostItem, PublicPost, reactTo, reactToPublic, Tally } from '../data/api';
import { useCircles } from '../hooks/useCircles';
import { useSafety } from '../hooks/useSafety';
import { ago } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

const HEART = '❤️';
const QUICK = [HEART, '😂', '🔥', '😮', '😢', '👍'];
const openPost = (id: string) => router.push(`/post/${id}`);

// Shown at its own shape, within reason, so nobody's head is cut off.
function Photo({ uri, label, veil }: { uri: string; label: string; veil?: string }) {
  const [ratio, setRatio] = useState(1);
  useEffect(() => { Image.getSize(sized(uri, 'm'), (w, h) => w && h && setRatio(Math.min(1.6, Math.max(0.8, w / h))), () => {}); }, [uri]);
  const photo = <Pic uri={uri} accessibilityLabel={label} resizeMode="cover" style={{ width: '100%', aspectRatio: ratio, backgroundColor: Ink.wash }} />;
  return veil ? <Veiled uri={uri} id={veil} ratio={ratio}>{photo}</Veiled> : photo;
}

const tallyOf = (item: PostItem, me?: string): Tally[] => (item.public ? item.tally : item.reactions.map((r) => ({ emoji: r.emoji, count: r.userIds.length, mine: Boolean(me && r.userIds.includes(me)) })));

// Tap the heart to love it, hold it for the others. The same reactions as in the chat.
function Actions({ item, me, onComment, onWatch, onShare }: { item: PostItem; me?: string; onComment: () => void; onWatch?: () => void; onShare?: () => void }) {
  const toast = useToast();
  const start = tallyOf(item, me), replies = item.replies;
  const [list, setList] = useState(start);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null); // where the choices float, while they are open
  const row = useRef<View>(null);
  const show = () => row.current?.measure((_x, _y, _w, height, left, top) => setAt({ left: left + 12, top: top > 130 ? top - 56 : top + height }));
  useEffect(() => { setList(start); }, [JSON.stringify(start)]);
  const mine = list.find((r) => r.mine)?.emoji;
  const total = list.reduce((sum, r) => sum + r.count, 0);
  const rest = list.map((r) => r.emoji).filter((e) => e !== (mine ?? HEART)).slice(0, 3);
  async function react(emoji: string) {
    setAt(null);
    const next = mine === emoji ? null : emoji;
    try { setList(item.public ? (await reactToPublic(item.id, next)).tally : tallyOf({ ...item, ...(await reactTo(item.id, next)) }, me)); }
    catch (e: any) { toast.show(e?.message ?? 'Could not react. Try again.', 'error'); }
  }
  return (
    <View>
      <Modal visible={Boolean(at)} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => setAt(null)}>
        <Pressable accessibilityLabel="Close reactions" style={StyleSheet.absoluteFill} onPress={() => setAt(null)} onTouchMove={() => setAt(null)} />
        <View style={[s.picker, at]}>
          {QUICK.map((emoji) => (
            <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`React ${emoji}`} onPress={() => react(emoji)} style={[s.emoji, mine === emoji && { backgroundColor: Ink.chosen }]}>
              <T style={{ fontSize: 25, lineHeight: 32 }}>{emoji}</T>
            </Pressable>
          ))}
        </View>
      </Modal>
      <View ref={row} collapsable={false} style={s.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${mine ? 'Unlike' : 'Like'}${total ? `, ${total}` : ''}`} accessibilityHint="Hold for more reactions" onPress={() => react(mine ?? HEART)} onLongPress={show} style={s.action}>
          {mine && mine !== HEART ? <T style={{ fontSize: 22, lineHeight: 28 }}>{mine}</T> : <Ionicons name={mine ? 'heart' : 'heart-outline'} size={26} color={mine ? Ink.hot : Ink.text} />}
          {rest.length > 0 && <T style={{ fontSize: 15, lineHeight: 21, letterSpacing: -2 }}>{rest.join('')} </T>}
          {total > 0 && <T as="label" color={Ink.muted} style={{ fontSize: 14 }}>{total}</T>}
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose a reaction" onPress={show} style={s.action}>
          <Ionicons name={at ? 'happy' : 'happy-outline'} size={25} color={at ? Ink.hot : Ink.text} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Comment${replies ? `, ${replies}` : ''}`} onPress={onComment} style={s.action}>
          <Ionicons name="chatbubble-outline" size={23} color={Ink.text} />
          {replies > 0 && <T as="label" color={Ink.muted} style={{ fontSize: 14 }}>{replies}</T>}
        </Pressable>
        {onShare && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Pass it on${item.public && item.reposts ? `, ${item.reposts} ${item.reposts === 1 ? 'repost' : 'reposts'}` : ''}`} onPress={onShare} style={s.action}>
            <Ionicons name={item.public && item.reposted ? 'repeat' : 'paper-plane-outline'} size={item.public && item.reposted ? 25 : 23} color={item.public && item.reposted ? Ink.hot : Ink.text} />
            {item.public && Boolean(item.reposts) && <T as="label" color={Ink.muted} style={{ fontSize: 14 }}>{item.reposts}</T>}
          </Pressable>
        )}
        {onWatch && (
          <Pressable accessibilityRole="button" accessibilityLabel="Watch full screen" onPress={onWatch} style={[s.action, { marginLeft: 'auto', justifyContent: 'center' }]}>
            <Ionicons name="expand-outline" size={23} color={Ink.text} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

// `whole` is the post on its own page, with its comments under it.
// `onChange`: it was reposted, or a repost was taken back. On lists that is the same as `onGone`, a fresh look.
export default function FeedCard({ item, me, onGone, onChange = onGone, whole, onComment }: { item: FeedItem; me?: string; onGone: () => void; onChange?: () => void; whole?: boolean; onComment?: () => void }) {
  const { circles } = useCircles();
  if (item.kind === 'moment') {
    const [first, ...rest] = item.covers;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Watch ${item.title}`} onPress={() => router.push(`/moment/${item.id}`)} style={({ pressed }) => [s.post, pressed && { opacity: 0.85 }]}>
        <View style={s.head}>
          <View style={s.circle}><Cover small circle={circles.find((c) => c.id === item.circleId)} /></View>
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
  // A repost without words is the post itself, under a line that says who passed it on.
  if (item.public && item.repost !== undefined && !item.text) return item.repost ? <Post item={item.repost} me={me} onGone={onGone} onChange={onChange} by={item} /> : null;
  return <Post item={item} me={me} onGone={onGone} onChange={onChange} whole={whole} onComment={onComment} />;
}

function Post({ item, me, onGone, onChange, whole, onComment, by }: { item: PostItem; me?: string; onGone: () => void; onChange: () => void; whole?: boolean; onComment?: () => void; by?: PublicPost }) {
  const toast = useToast();
  const { circles } = useCircles();
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  const { actionsFor, safety } = useSafety(item.public ? null : item.circleId, onGone);
  const own = item.public ? item.mine : item.from.id === me;
  const first = item.from.name.split(' ')[0], name = item.public ? item.from.name : first;
  // Inside a circle someone may go by another name, so only public posts lead to a person's page.
  const about = () => (item.public ? router.push(`/person/${item.from.id.replace('@', '')}`) : router.push(`/circle/${item.circleId}/chat`));
  const comment = onComment ?? (() => openPost(item.id));
  async function remove() {
    try { await (item.public ? deletePublicPost(item.id) : deleteMessage(item.id)); onGone(); toast.show('Deleted', 'success'); }
    catch (e: any) { toast.show(e?.message ?? 'Not deleted. Try again.', 'error'); }
  }
  const actions: Action[] = [
    item.public ? { label: own ? 'See your public page' : `See ${first}'s page`, icon: 'person-outline', onPress: about }
      : { label: `Open ${item.circleName}`, icon: 'chatbubbles-outline', onPress: about },
    ...(own ? [{ label: item.public ? 'Delete' : 'Delete for everyone', icon: 'trash-outline' as const, danger: true, onPress: remove }]
      : [...actionsFor({ userId: item.from.id, name: first, messageId: item.id, kind: 'post' }),
        ...(!item.public && circles.find((c) => c.id === item.circleId)?.canModerate ? [{ label: 'Delete for everyone', icon: 'trash-outline' as const, danger: true, onPress: remove }] : [])]),
  ];
  // A ghost post goes while you are looking at it, too.
  const until = item.public ? item.until : undefined, [over, setOver] = useState(false);
  useEffect(() => {
    const wait = until ? Date.parse(until) - Date.now() : Infinity;
    setOver(wait <= 0);
    if (wait <= 0 || wait > 2 ** 31 - 1) return;
    const timer = setTimeout(() => setOver(true), wait);
    return () => clearTimeout(timer);
  }, [until]);
  if (over) return <View style={[s.post, { alignItems: 'center', paddingVertical: 24 }]}><Ghost size={30} color={Ink.muted} /><T as="small" color={Ink.muted}>This ghost post is gone</T></View>;
  const shared = item.public ? undefined : item.sharedPost;
  const words = item.text && !(shared && item.text === SHARED) ? <T style={s.words}>{item.text}</T> : null;
  return (
    <View style={[s.post, whole && { borderTopWidth: 0, paddingTop: 0 }]}>
      {by && (
        <Pressable accessibilityRole="button" accessibilityLabel={by.mine ? 'You reposted this' : `${by.from.name} reposted this. See their page`} onPress={() => router.push(`/person/${by.from.id.replace('@', '')}`)} style={s.by}>
          <Ionicons name="repeat" size={17} color={Ink.muted} /><T as="small" color={Ink.muted}>{by.mine ? 'You' : by.from.name} reposted, {ago(by.at)}</T>
        </Pressable>
      )}
      <View style={s.head}>
        <Face face={item.from.face} size={42} />
        <Pressable accessibilityRole="button" accessibilityLabel={item.public ? `See ${name}'s page` : `Open ${item.circleName}`} onPress={about} style={{ flex: 1 }}>
          <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{own ? 'You' : name}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name={item.public ? 'globe-outline' : 'lock-closed'} size={item.public ? 13 : 11} color={Ink.muted} />
            <T as="small" color={Ink.muted} numberOfLines={1} style={{ flex: 1 }}>{item.public ? 'Everyone' : item.circleName}, {ago(item.at)}{item.public && item.sensitive ? ', Sensitive' : ''}</T>
          </View>
        </Pressable>
        {item.public && item.until ? <GhostMark until={item.until} /> : null}
        <IconButton icon="ellipsis-vertical" label={`More about ${own ? 'your' : `${first}'s`} post`} size={19} color={Ink.muted} onPress={() => setMenu(true)} />
      </View>
      {item.public && item.hidden ? <T as="small" color={Ink.hot} style={{ paddingHorizontal: 16 }}>{item.held ? 'Only you can see this for now. We are checking the photo.' : 'Only you can see this. People reported it, and we are checking.'}</T> : null}
      {words && !whole ? <Pressable accessibilityRole="button" accessibilityLabel={`${item.text}. Open post`} onPress={() => openPost(item.id)}>{words}</Pressable> : words}
      {item.photoUri ? <Photo uri={item.photoUri} label={`Photo from ${item.from.name}`} veil={item.public && item.sensitive && !own ? item.id : undefined} /> : null}
      {shared ? <SharedPost id={shared} wide /> : null}
      {item.public && item.repost !== undefined ? <SharedPost id={item.repost?.id ?? ''} known={item.repost} wide /> : null}
      {item.url ? <LinkCard url={item.url} known={item.link} wide /> : null}
      <Actions item={item} me={me} onComment={comment} onShare={item.public && !item.hidden ? () => setSharing(true) : undefined} onWatch={!item.public && item.link && (item.link.shape === 'tall' || item.link.shape === 'wide') && !item.link.isSong ? () => router.push({ pathname: '/watch', params: { url: item.link!.url } }) : undefined} />
      <ActionMenu title={own ? 'Your post' : `${first}'s post`} actions={menu ? actions : null} onClose={() => setMenu(false)} />
      {sharing && item.public && <ShareSheet post={item} onClose={() => setSharing(false)} onReposted={onChange} />}
      {safety}
    </View>
  );
}

const s = StyleSheet.create({
  post: { borderTopWidth: 1, borderTopColor: Ink.line, paddingTop: 13, paddingBottom: 7, gap: 11 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingLeft: 16, paddingRight: 6 },
  by: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 27, marginBottom: -4, minHeight: 22 },
  circle: { width: 42, height: 42, borderRadius: 21, overflow: 'hidden' },
  words: { fontSize: 17, lineHeight: 24, paddingHorizontal: 16 },
  actions: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 6 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, minWidth: 48, paddingHorizontal: 8 },
  picker: { position: 'absolute', flexDirection: 'row', padding: 4, borderRadius: 28, boxShadow: '0 6px 24px rgba(0,0,0,0.22)', backgroundColor: Ink.pop },
  emoji: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', right: 16, bottom: 16, width: 56, height: 56, borderRadius: 28, backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
});
