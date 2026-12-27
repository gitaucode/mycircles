import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Cover, Face, IconButton, T } from './ui';
import { Font, Ink } from '../constants/theme';
import { SITE } from '../constants/server';
import { getDirectPeople, Person, postMessage, PublicPost, repostPublic, startDirect, undoRepost } from '../data/api';
import { useCircles } from '../hooks/useCircles';
import { useToast } from '../providers/ToastProvider';
import { SHARED } from './SharedPost';

type Friend = Person & { username: string };

// Everything you can do to pass a public post on: repost it, send it to a circle or a person, or take the link outside.
export default function ShareSheet({ post, onClose, onReposted }: { post: PublicPost; onClose: () => void; onReposted?: () => void }) {
  const { circles } = useCircles();
  const toast = useToast();
  const [people, setPeople] = useState<Friend[]>([]);
  const [picked, setPicked] = useState<string[]>([]); // a circle's id, or a person's username
  const [words, setWords] = useState('');
  const [quoting, setQuoting] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [postId] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`); // one share, so the feed shows it once
  const ghost = Boolean(post.until);
  useEffect(() => { let live = true; getDirectPeople().then((list) => live && setPeople(list), () => {}); return () => { live = false; }; }, []);
  const flip = (id: string) => setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));

  async function send() {
    setBusy(true);
    const done = [...sent];
    try {
      for (const id of picked.filter((x) => !done.includes(x))) {
        const person = people.find((p) => p.username === id);
        const to = person ? (await startDirect({ username: id })).id : id;
        await postMessage(to, { type: 'text', text: words.trim() || SHARED, sharedPost: post.id, ...(person ? {} : { postId }) });
        done.push(id);
      }
      onClose();
      const only = picked.length === 1 ? circles.find((c) => c.id === picked[0])?.name ?? people.find((p) => p.username === picked[0])?.name : null;
      toast.show(only ? `Sent to ${only}` : `Sent to ${picked.length}`, 'success');
    } catch (e: any) { setSent(done); setBusy(false); toast.show(e?.message ?? 'Not sent. Try again.', 'error'); }
  }
  async function repost(text?: string) {
    setBusy(true);
    try { await repostPublic(post.id, text); onClose(); toast.show('Reposted for everyone', 'success'); onReposted?.(); }
    catch (e: any) { setBusy(false); toast.show(e?.message ?? 'Not reposted. Try again.', 'error'); }
  }
  async function undo() {
    setBusy(true);
    try { await undoRepost(post.id); onClose(); toast.show('Repost taken back', 'success'); onReposted?.(); }
    catch (e: any) { setBusy(false); toast.show(e?.message ?? 'That did not work. Try again.', 'error'); }
  }
  async function outside() {
    const link = `${SITE}/p/${post.id}`, nav: any = Platform.OS === 'web' ? navigator : null;
    try {
      if (nav && !nav.share) { await nav.clipboard.writeText(link); toast.show('Link copied', 'success'); }
      else await Share.share({ message: `${post.mine ? 'My post' : `${post.from.name}’s post`} on Palday: ${link}` });
      onClose();
    } catch { /* closed the phone's own menu */ }
  }
  const way = (icon: keyof typeof Ionicons.glyphMap, label: string, go: () => void, on = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={go} style={({ pressed }) => [s.way, on && { backgroundColor: Ink.text }, (pressed || busy) && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={24} color={on ? Ink.white : Ink.text} />
      <T as="label" color={on ? Ink.white : Ink.text} style={{ fontSize: 14, lineHeight: 17, textAlign: 'center' }}>{label}</T>
    </Pressable>
  );
  const who = (id: string, name: string, picture: React.ReactNode) => {
    const on = picked.includes(id);
    return (
      <Pressable key={id} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={name} onPress={() => flip(id)} style={s.who}>
        <View style={[s.ring, on && { borderColor: Ink.accent }]}>{picture}{on && <View style={s.tick}><Ionicons name="checkmark" size={14} color={Ink.on} /></View>}</View>
        <T as="small" numberOfLines={1} color={on ? Ink.text : Ink.soft} style={{ fontSize: 13, maxWidth: 70 }}>{name}</T>
      </Pressable>
    );
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={s.veil}>
        <Pressable accessibilityLabel="Close sharing" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={s.sheet}>
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 32 }}>
            {quoting && <IconButton icon="chevron-back" label="Back" size={22} onPress={() => { setQuoting(false); setWords(''); }} />}
            <T as="heading" style={{ flex: 1 }}>{quoting ? 'Repost with your words' : 'Pass it on'}</T>
          </View>
          {quoting ? (
            <>
              <TextInput autoFocus cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel="Your words" value={words} onChangeText={setWords} multiline maxLength={500} placeholder={`Say something about ${post.mine ? 'your' : `${post.from.name.split(' ')[0]}’s`} post`} placeholderTextColor={Ink.muted} style={[s.words, { minHeight: 96, textAlignVertical: 'top' }]} />
              <Button label="Repost for everyone" busy={busy} disabled={!words.trim()} onPress={() => repost(words.trim())} />
            </>
          ) : (
            <>
              {ghost ? <T as="small" color={Ink.muted}>A ghost post is meant to go, so it can’t be reposted or taken outside Palday.</T> : (
                <View style={{ flexDirection: 'row', gap: 9 }}>
                  {post.reposted ? way('repeat', 'Undo repost', undo, true) : way('repeat', 'Repost', () => repost())}
                  {way('create-outline', 'Add your words', () => { setQuoting(true); setWords(''); })}
                  {post.outside && way(Platform.OS === 'ios' ? 'share-outline' : 'share-social-outline', 'WhatsApp and more', outside)}
                </View>
              )}
              {circles.length + people.length > 0 ? (
                <>
                  <View style={{ gap: 10 }}>
                    <T as="label">Send it to</T>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
                      {circles.map((c) => who(c.id, c.name, <View style={s.circle}><Cover small circle={c} /></View>))}
                      {people.map((p) => who(p.username, p.name.split(' ')[0], <Face face={p.face} size={56} />))}
                    </ScrollView>
                  </View>
                  {picked.length > 0 && (
                    <>
                      <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel="Add a message" value={words} onChangeText={setWords} multiline maxLength={500} placeholder="Add a message (optional)" placeholderTextColor={Ink.muted} style={s.words} />
                      <Button label={picked.length > 1 ? `Send to ${picked.length}` : 'Send'} busy={busy} onPress={send} />
                    </>
                  )}
                </>
              ) : (
                <>
                  <T color={Ink.soft}>Start a circle with your friends, then you can send posts to them.</T>
                  <Button label="Start a circle" kind="quiet" onPress={() => { onClose(); router.push('/modal/create-circle'); }} />
                </>
              )}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  veil: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'flex-end', padding: 16, paddingBottom: 24 },
  sheet: { width: '100%', maxWidth: 480, borderRadius: 28, padding: 20, gap: 18, backgroundColor: Ink.raised, overflow: 'hidden' },
  way: { flex: 1, minHeight: 88, borderRadius: 20, paddingHorizontal: 6, paddingVertical: 12, gap: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.glass },
  who: { width: 72, alignItems: 'center', gap: 5 },
  ring: { padding: 3, borderRadius: 34, borderWidth: 2.5, borderColor: 'transparent' },
  circle: { width: 56, height: 56, borderRadius: 28, overflow: 'hidden' },
  tick: { position: 'absolute', right: 0, bottom: 0, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.accent },
  words: { minHeight: 48, maxHeight: 140, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: Ink.glass, fontFamily: Font.regular, fontSize: 16, lineHeight: 23, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
});
