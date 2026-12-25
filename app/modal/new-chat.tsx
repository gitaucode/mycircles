import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Face, Field, Sheet, T } from '../../components/ui';
import { Ink } from '../../constants/theme';
import { discover, getDirectPeople, Person, startDirect } from '../../data/api';
import { useToast } from '../../providers/ToastProvider';

type Someone = Person & { username: string };

// Who to write to: people from your circles first, or anyone by name.
export default function NewChat() {
  const toast = useToast();
  const [people, setPeople] = useState<Someone[] | null>(null);
  const [query, setQuery] = useState('');
  const [others, setOthers] = useState<Someone[]>([]);
  const [busy, setBusy] = useState('');
  useEffect(() => { getDirectPeople().then(setPeople).catch(() => setPeople([])); }, []);
  const find = query.trim().toLowerCase().replace(/^@/, '');
  const mine = (people ?? []).filter((p) => p.name.toLowerCase().includes(find) || p.username.includes(find));
  useEffect(() => {
    if (find.length < 2) return setOthers([]);
    let live = true;
    const timer = setTimeout(() => discover(query).then((r) => live && setOthers(r.people as Someone[])).catch(() => {}), 350);
    return () => { live = false; clearTimeout(timer); };
  }, [find, query]);
  const strangers = others.filter((o) => !people?.some((p) => p.username === o.username));
  async function open(person: Someone) {
    setBusy(person.username);
    try { router.replace(`/circle/${(await startDirect({ username: person.username })).id}/chat`); }
    catch (e: any) { setBusy(''); toast.show(e?.message ?? 'That did not work. Try again.', 'error'); }
  }
  const row = (person: Someone) => (
    <Pressable key={person.username} accessibilityRole="button" accessibilityLabel={`Message ${person.name}`} disabled={Boolean(busy)} onPress={() => open(person)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 60, opacity: pressed ? 0.7 : 1 })}>
      <Face face={person.face} size={48} />
      <View style={{ flex: 1 }}><T as="label" numberOfLines={1}>{person.name}</T><T as="small" color={Ink.muted} numberOfLines={1}>{person.username}</T></View>
      {busy === person.username && <ActivityIndicator color={Ink.text} />}
    </Pressable>
  );
  return (
    <Sheet title="New chat" solid>
      <Field label="Who to?" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} placeholder="A name or @username" />
      {!people ? <ActivityIndicator color={Ink.text} /> : (
        <>
          {mine.length > 0 && <View style={{ gap: 4 }}><T as="heading">From your circles</T>{mine.map(row)}</View>}
          {strangers.length > 0 && <View style={{ gap: 4 }}><T as="heading">Other people</T><T as="small" color={Ink.muted}>You can send one message. They choose if they want to chat.</T>{strangers.map(row)}</View>}
          {!mine.length && !strangers.length && <T color={Ink.soft} style={{ textAlign: 'center', paddingVertical: 20 }}>{find ? 'Nobody by that name.' : 'People from your circles show up here. You can also search for anyone by name.'}</T>}
        </>
      )}
    </Sheet>
  );
}
