import { SongCard } from '../../components/Songs';
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import FeedCard from '../../components/FeedCard';
import { SignChip, StarCard } from '../../components/Stars';
import { ActionMenu, Button, Face, goBack, IconButton, T } from '../../components/ui';
import { Ink } from '../../constants/theme';
import { addCircleMember, ApiError, getPerson, PublicPost } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useMessagePerson } from '../../hooks/useDirects';
import { useSafety } from '../../hooks/useSafety';
import { useToast } from '../../providers/ToastProvider';

type Page = Awaited<ReturnType<typeof getPerson>>;

// What anyone can see about someone: their profile and what they posted for everyone. Never which private circles they are in.
export default function PersonScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { circles } = useCircles();
  const toast = useToast();
  const { message, busy } = useMessagePerson();
  const [page, setPage] = useState<Page | null>(null);
  const [posts, setPosts] = useState<PublicPost[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [problem, setProblem] = useState<'' | 'gone' | 'offline'>('');
  const [menu, setMenu] = useState(false);
  const [inviting, setInviting] = useState(false);
  const loading = useRef(false);
  const leave = () => (router.canGoBack() ? goBack() : router.replace('/(tabs)/home'));
  const { actionsFor, safety } = useSafety(null, leave);

  const load = useCallback(async () => {
    try { const now = await getPerson(username); setPage(now); setPosts(now.posts.items); setNext(now.posts.next); setProblem(''); }
    catch (e) { setProblem(e instanceof ApiError && e.status === 404 ? 'gone' : 'offline'); }
  }, [username]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  async function older() {
    if (!next || loading.current) return;
    loading.current = true;
    try { const more = (await getPerson(username, next)).posts; setPosts((list) => [...list, ...more.items.filter((m) => !list.some((p) => p.id === m.id))]); setNext(more.next); }
    catch { /* scrolling again retries */ } finally { loading.current = false; }
  }
  const person = page?.person, first = person?.name.split(' ')[0] ?? '';
  async function invite(id: string, circle: string) {
    try { const { status } = await addCircleMember(id, username); toast.show(status === 'member' ? `${first} is already in ${circle}` : `${first} is invited to ${circle}`, 'success'); }
    catch (e: any) { toast.show(e?.message ?? 'Not invited. Try again.', 'error'); }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top']}>
      <View style={s.bar}>
        <IconButton icon="chevron-back" label="Back" onPress={leave} />
        <View style={{ flex: 1 }} />
        {person && !page.mine && <IconButton icon="ellipsis-vertical" label={`More about ${first}`} size={20} onPress={() => setMenu(true)} />}
      </View>
      {!person ? (problem ? (
        <View style={s.none}><T as="heading" style={{ textAlign: 'center' }}>{problem === 'gone' ? 'Nobody here by that name' : 'Could not load this page'}</T><Button label={problem === 'gone' ? 'Go back' : 'Try again'} kind="quiet" onPress={problem === 'gone' ? leave : load} /></View>
      ) : <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} />) : (
        <FlatList data={posts} keyExtractor={(p) => p.id} renderItem={({ item }) => <FeedCard item={item} onGone={load} />} onEndReached={older} onEndReachedThreshold={1} contentContainerStyle={s.page}
          ListHeaderComponent={
            <View style={{ alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingBottom: 26 }}>
              <Face face={person.face} size={116} />
              <View style={{ alignItems: 'center', gap: 4 }}>
                <T as="title" style={{ textAlign: 'center' }}>{person.name}</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 9 }}>
                  <T color={Ink.muted}>{person.username}</T>
                  {person.stars && <SignChip sign={person.stars.sign} />}
                </View>
                {person.bio ? <T color={Ink.soft} style={{ textAlign: 'center', maxWidth: 340, marginTop: 6 }}>{person.bio}</T> : null}
                {page.together.length > 0 && <T as="small" style={{ textAlign: 'center', marginTop: 6 }}>You are both in {page.together.join(', ')}</T>}
              </View>
              {page.mine ? <T as="small" color={Ink.muted} style={{ textAlign: 'center' }}>This is what everyone can see about you.</T>
                : (
                  <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch', justifyContent: 'center' }}>
                    <Button label="Message" icon="chatbubble-outline" busy={busy} onPress={() => message({ username: person.username })} style={{ flex: 1, maxWidth: 220 }} />
                    {circles.length > 0 && <Button label="Invite" icon="person-add-outline" kind="quiet" onPress={() => setInviting(true)} style={{ flex: 1, maxWidth: 220 }} />}
                  </View>
                )}
              {person.song && (
                <View style={{ alignSelf: 'stretch', gap: 9 }}>
                  <T as="label">{page.mine ? 'Your song' : `${first}’s song`}</T>
                  <SongCard song={person.song} wide />
                </View>
              )}
              {person.stars && <StarCard sign={person.stars.sign} title={page.mine ? 'Your day' : `${first}’s day`} note={person.stars.day} line={person.stars.line} style={{ alignSelf: 'stretch' }} />}
            </View>
          }
          ListEmptyComponent={<T color={Ink.muted} style={{ textAlign: 'center', padding: 20 }}>{page.mine ? 'You have' : `${first} has`} not posted anything for everyone yet.</T>} />
      )}
      <ActionMenu title={first} actions={menu && person ? actionsFor({ userId: person.username, name: first }) : null} onClose={() => setMenu(false)} />
      <ActionMenu title={`Invite ${first} to`} actions={inviting ? circles.map((c) => ({ label: c.name, icon: 'people-outline' as const, onPress: () => invite(c.id, c.name) })) : null} onClose={() => setInviting(false)} />
      {safety}
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 8 },
  page: { paddingBottom: 60, width: '100%', maxWidth: 560, alignSelf: 'center' },
  none: { alignItems: 'center', gap: 16, padding: 40 },
});
