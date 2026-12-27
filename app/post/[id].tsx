import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import FeedCard from '../../components/FeedCard';
import { Action, ActionMenu, Button, Face, goBack, IconButton, T } from '../../components/ui';
import { Font, Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { addPublicComment, ApiError, deleteMessage, deletePublicComment, getPost, PostComment, PostItem, postMessage } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useSafety } from '../../hooks/useSafety';
import { ago } from '../../lib/ago';
import { useToast } from '../../providers/ToastProvider';

// A post and what people said about it. In a circle the comments are the same replies you see in its chat.
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, isAuthenticated, isLoading, offline } = useAuth();
  const out = !isLoading && !isAuthenticated && !offline; // came from a shared link, with no account yet
  const { circles } = useCircles();
  const toast = useToast();
  const [post, setPost] = useState<PostItem | null>(null);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [gone, setGone] = useState<'no' | 'gone' | 'offline'>('no');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [about, setAbout] = useState<PostComment | null>(null);
  const page = useRef<ScrollView>(null), box = useRef<TextInput>(null);

  const load = useCallback(async () => {
    try { const now = await getPost(id); setPost(now.post); setComments(now.comments); setGone('no'); }
    catch (e) { setGone(e instanceof ApiError && e.status === 404 ? 'gone' : 'offline'); }
  }, [id]);
  useFocusEffect(useCallback(() => {
    if (!isAuthenticated) return;
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load, isAuthenticated]));
  const { actionsFor, safety } = useSafety(post && !post.public ? post.circleId : null, load);

  async function send() {
    const text = words.trim();
    if (!text || busy || !post) return;
    setBusy(true);
    try {
      if (post.public) await addPublicComment(id, text);
      else await postMessage(post.circleId, { type: 'text', text, replyTo: id });
      setWords('');
      await load();
      setTimeout(() => page.current?.scrollToEnd({ animated: true }), 80);
    } catch (e: any) { toast.show(e?.message ?? 'Not sent. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  async function remove(comment: PostComment) {
    try { await (post?.public ? deletePublicComment(comment.id) : deleteMessage(comment.id)); await load(); }
    catch (e: any) { toast.show(e?.message ?? 'Not deleted. Try again.', 'error'); }
  }
  const first = about?.from.name.split(' ')[0] ?? '';
  const actions: Action[] | null = about && [
    ...(post?.public ? [{ label: about.mine ? 'See your public page' : `See ${first}'s page`, icon: 'person-outline' as const, onPress: () => router.push(`/person/${about.from.id.replace('@', '')}`) }] : []),
    ...(about.mine || (post?.public ? post.mine : circles.find((c) => c.id === post?.circleId)?.canModerate) ? [{ label: 'Delete comment', icon: 'trash-outline' as const, danger: true, onPress: () => remove(about) }] : []),
    ...(about.mine ? [] : actionsFor({ userId: about.from.id, name: first, messageId: about.id, kind: 'comment' })),
  ];
  const leave = () => (out ? router.replace('/') : router.canGoBack() ? goBack() : router.replace('/(tabs)/home'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={s.bar}><IconButton icon="chevron-back" label="Back" onPress={leave} /><T as="heading">Post</T></View>
        {out ? (
          <View style={[s.empty, { flex: 1, justifyContent: 'center', width: '100%', maxWidth: 440, alignSelf: 'center' }]}>
            <T as="title" style={{ textAlign: 'center' }}>Join in on Choomi</T>
            <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>You can react, comment and share your own. It takes a minute, and we bring you back here.</T>
            <Button label="Create an account" onPress={() => router.push({ pathname: '/register', params: { redirectTo: `/post/${id}` } })} style={{ alignSelf: 'stretch' }} />
            <Button label="I have an account" kind="quiet" onPress={() => router.push({ pathname: '/login', params: { redirectTo: `/post/${id}` } })} style={{ alignSelf: 'stretch' }} />
          </View>
        ) : !post ? (gone === 'no' ? <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} /> : (
          <View style={s.empty}>
            <T as="heading" style={{ textAlign: 'center' }}>{gone === 'gone' ? 'This post is not here any more' : 'Could not load the post'}</T>
            <Button label={gone === 'gone' ? 'Go back' : 'Try again'} kind="quiet" onPress={gone === 'gone' ? leave : load} />
          </View>
        )) : (
          <>
            <ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
              <FeedCard item={post} me={user?.id} whole onGone={leave} onChange={load} onComment={() => box.current?.focus()} />
              <View style={s.list}>
                {comments.length === 0 && <T color={Ink.muted} style={{ textAlign: 'center', paddingVertical: 22 }}>No comments yet. Say something first.</T>}
                {comments.map((c) => (
                  <Pressable key={c.id} onLongPress={() => setAbout(c)} style={{ flexDirection: 'row', gap: 11 }}>
                    <Face face={c.from.face} size={36} />
                    <View style={{ flex: 1, gap: 1 }}>
                      <T as="small" color={Ink.muted} numberOfLines={1}><T as="label" style={{ fontSize: 15 }}>{c.mine ? 'You' : post.public ? c.from.name : c.from.name.split(' ')[0]}</T>  {ago(c.at)}</T>
                      <T>{c.text}</T>
                    </View>
                    <IconButton icon="ellipsis-horizontal" label={`More about ${c.mine ? 'your' : `${c.from.name.split(' ')[0]}'s`} comment`} size={18} color={Ink.muted} onPress={() => setAbout(c)} />
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            {!(post.public && post.hidden) && (
              <View style={s.foot}>
                <View style={s.write}>
                  <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" ref={box} accessibilityLabel="Write a comment" value={words} onChangeText={setWords} multiline maxLength={500} placeholder={post.public ? 'Comment for everyone' : `Comment in ${post.circleName}`} placeholderTextColor={Ink.muted} style={s.input}
                    onKeyPress={(e: any) => { if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) { e.preventDefault(); send(); } }} />
                  <IconButton icon="arrow-up" label="Send comment" size={21} color={Ink.white} back={Ink.text} disabled={!words.trim() || busy} onPress={send} />
                </View>
              </View>
            )}
          </>
        )}
      </KeyboardAvoidingView>
      <ActionMenu title={about?.mine ? 'Your comment' : `${first}'s comment`} actions={actions} onClose={() => setAbout(null)} />
      {safety}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 54, paddingHorizontal: 8 },
  page: { paddingBottom: 20, width: '100%', maxWidth: 560, alignSelf: 'center' },
  list: { gap: 18, paddingLeft: 16, paddingRight: 6, paddingTop: 16, marginTop: 4, borderTopWidth: 1, borderTopColor: Ink.line },
  foot: { paddingHorizontal: 12, paddingVertical: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
  write: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, borderRadius: 26, padding: 4, paddingLeft: 18, backgroundColor: Ink.field },
  input: { flex: 1, minHeight: 44, maxHeight: 130, paddingVertical: 11, fontFamily: Font.regular, fontSize: 16, lineHeight: 22, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
  empty: { alignItems: 'center', gap: 16, padding: 40 },
});
