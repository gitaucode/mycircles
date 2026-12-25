import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import CirclePicks from './CirclePicks';
import { Button, T } from './ui';
import { Font, Ink } from '../constants/theme';
import { postMessage } from '../data/api';
import { useCircles } from '../hooks/useCircles';
import { useToast } from '../providers/ToastProvider';
import { SHARED } from './SharedPost';

// Passes a public post on to your circles, into the chat and onto their feed.
export default function ShareSheet({ post, onClose }: { post: string; onClose: () => void }) {
  const { circles } = useCircles();
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>(circles.length === 1 ? [circles[0].id] : []);
  const [words, setWords] = useState('');
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [postId] = useState(() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`); // one share, so the feed shows it once
  async function share() {
    setBusy(true);
    const done = [...sent];
    try {
      for (const id of picked.filter((c) => !done.includes(c))) { await postMessage(id, { type: 'text', text: words.trim() || SHARED, sharedPost: post, postId }); done.push(id); }
      onClose();
      toast.show(picked.length === 1 ? `Shared to ${circles.find((c) => c.id === picked[0])?.name ?? 'your circle'}` : `Shared to ${picked.length} circles`, 'success');
    } catch (e: any) { setSent(done); setBusy(false); toast.show(e?.message ?? 'Not shared. Try again.', 'error'); }
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={s.veil}>
        <Pressable accessibilityLabel="Close sharing" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={s.sheet}>
          <T as="heading">Share to your circles</T>
          {circles.length ? (
            <>
              <ScrollView style={{ maxHeight: 230, flexGrow: 0 }} keyboardShouldPersistTaps="handled"><CirclePicks which picked={picked} onChange={setPicked} /></ScrollView>
              <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel="Add a message" value={words} onChangeText={setWords} multiline maxLength={500} placeholder="Add a message (optional)" placeholderTextColor={Ink.muted} style={s.words} />
              <Button label={picked.length > 1 ? `Share to ${picked.length} circles` : 'Share'} busy={busy} disabled={!picked.length} onPress={share} />
            </>
          ) : (
            <>
              <T color={Ink.soft}>Start a circle with your friends, then you can share posts with them.</T>
              <Button label="Start a circle" onPress={() => { onClose(); router.push('/modal/create-circle'); }} />
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  veil: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'flex-end', padding: 16, paddingBottom: 24 },
  sheet: { width: '100%', maxWidth: 480, borderRadius: 28, padding: 20, gap: 16, backgroundColor: Ink.raised },
  words: { minHeight: 48, maxHeight: 120, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: Ink.glass, fontFamily: Font.regular, fontSize: 16, lineHeight: 23, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
});
