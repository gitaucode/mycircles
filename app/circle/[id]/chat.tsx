import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { Action, ActionMenu, Backdrop, Button, Cluster, glass, Face, goBack, IconButton, T } from '../../../components/ui';
import SharedPost, { SHARED } from '../../../components/SharedPost';
import LinkCard, { openLink, playableLink, trimLink } from '../../../components/LinkCard';
import VoiceNote, { clock } from '../../../components/VoiceNote';
import { Font, Ink } from '../../../constants/theme';
import { useAuth } from '../../../contexts/AuthContext';
import { AuthUser, getCircleDetails, uploadMedia } from '../../../data/api';
import { useCircles } from '../../../hooks/useCircles';
import { ChatMessage, useMessages } from '../../../hooks/useMessages';
import { useSafety } from '../../../hooks/useSafety';
import { useToast } from '../../../providers/ToastProvider';

const QUICK = ['❤️', '😂', '🔥', '😮', '😢', '👍'];
const EMOJI = ['😂', '❤️', '🔥', '😭', '🙏', '👏', '😍', '🎉', '💯', '👀', '🤝', '😅', '🥳', '😎', '🙌', '💀', '🤔', '👍'];

type Row = ChatMessage & { starts: boolean; ends: boolean; day?: string };

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

function dayName(iso: string) {
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
}

// Messages sent together read as one. The time shows once per stretch of talking; tap a message for its own.
function group(messages: ChatMessage[]): Row[] {
  const near = (a?: ChatMessage, b?: ChatMessage) => Boolean(a && b && a.senderId === b.senderId
    && a.type !== 'moment' && b.type !== 'moment' && Math.abs(+new Date(a.timestamp) - +new Date(b.timestamp)) < 5 * 60000
    && new Date(a.timestamp).toDateString() === new Date(b.timestamp).toDateString());
  return messages.map((m, i) => ({
    ...m,
    starts: !near(messages[i - 1], m),
    ends: !near(m, messages[i + 1]),
    day: i === 0 || +new Date(m.timestamp) - +new Date(messages[i - 1].timestamp) > 60 * 60000
      || new Date(messages[i - 1].timestamp).toDateString() !== new Date(m.timestamp).toDateString()
      ? `${dayName(m.timestamp)} ${time(m.timestamp)}` : undefined,
  }));
}

const quoted = (r: { type: string; text?: string }) => (r.type === 'deleted' ? 'Message deleted' : r.type === 'memory' ? 'Photo' : r.type === 'voice' ? 'Voice note' : r.text ?? '');

// Links in a message can be tapped.
function Words({ text, color }: { text: string; color: string }) {
  return (
    <T color={color} style={Platform.OS === 'web' ? { overflowWrap: 'anywhere' } as any : null}>
      {text.split(/(https?:\/\/[^\s<>"']+)/i).map((part, i) => {
        if (i % 2 === 0) return part;
        const link = trimLink(part);
        return <React.Fragment key={i}><T accessibilityRole="link" color={color} style={{ textDecorationLine: 'underline' }} onPress={() => openLink(link)}>{link}</T>{part.slice(link.length)}</React.Fragment>;
      })}
    </T>
  );
}

function Bubble({ m, own, me, onHold, onPhoto, onReact }: { m: Row; own: boolean; me?: string; onHold?: () => void; onPhoto: (url: string) => void; onReact: (emoji: string | null) => void }) {
  const [showTime, setShowTime] = useState(false);
  const front = own ? Ink.white : Ink.text;
  if (m.type === 'moment') {
    const out = m.text?.startsWith('The photos');
    return (
      <View>
        {m.day && <T as="small" color={Ink.soft} style={s.day}>{m.day}</T>}
        <Pressable accessibilityRole="button" accessibilityLabel={m.text} onPress={() => m.planId && router.push(`/moment/${m.planId}`)} style={({ pressed }) => [s.moment, glass, pressed && { opacity: 0.8 }]}>
          <View style={s.momentIcon}><Ionicons name={out ? 'images' : m.text?.startsWith("It's on") ? 'sparkles' : 'camera'} size={22} color={Ink.white} /></View>
          <View style={{ flex: 1 }}>
            <T as="label">{m.text}</T>
            <T as="small" color={Ink.soft}>{out ? 'Tap to watch it together' : m.text?.startsWith("It's on") ? 'You all share one camera on the day' : 'Everyone going can add photos'}</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Ink.soft} />
        </Pressable>
      </View>
    );
  }
  let content;
  if (m.type === 'deleted') {
    content = <View style={s.gone}><T as="small" color={Ink.soft}>{own ? 'You deleted this message' : 'This message was deleted'}</T></View>;
  } else if (m.type === 'memory') {
    content = (
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Photo from ${m.senderName}`} onLongPress={onHold} onPress={() => m.mediaUrl && onPhoto(m.mediaUrl)}>
        <Image source={{ uri: m.mediaUrl }} style={s.photo} />
        {m.memoryCaption ? <T style={{ maxWidth: 236, paddingHorizontal: 6, paddingTop: 6 }}>{m.memoryCaption}</T> : null}
      </Pressable>
    );
  } else {
    const link = m.type === 'text' ? playableLink(m.text) : undefined;
    const words = link ? (m.text ?? '').replace(link, '').replace(/\s{2,}/g, ' ').trim() : m.sharedPost && m.text === SHARED ? '' : m.text ?? ''; // the card stands in for the link
    const bubble = (link || m.sharedPost) && !words && !m.replyTo && !m.story ? null : (
      <Pressable onLongPress={onHold} onPress={() => setShowTime(!showTime)} style={[s.bubble, own ? { backgroundColor: Ink.text } : glass]}>
        {m.replyTo && (
          <View style={[s.quote, { borderLeftColor: own ? '#8D8896' : Ink.soft }]}>
            <T as="small" color={front} style={{ fontFamily: Font.strong }}>{m.replyTo.name.split(' ')[0]}</T>
            <T as="small" color={own ? '#55505F' : Ink.soft} numberOfLines={2}>{quoted(m.replyTo)}</T>
          </View>
        )}
        {m.story && (
          <View style={[s.quote, { borderLeftColor: own ? '#8D8896' : Ink.soft }]}>
            <T as="small" color={front} style={{ fontFamily: Font.strong }}>{m.story.userId === me ? 'Your story' : `${m.story.name.split(' ')[0]}'s story`}</T>
            {m.story.text ? <T as="small" color={own ? '#55505F' : Ink.soft} numberOfLines={2}>{m.story.text}</T> : null}
          </View>
        )}
        {m.type === 'voice'
          ? <VoiceNote url={m.mediaUrl} durationMs={Number(m.voiceDuration) || 0} color={front} track={own ? '#D5D3DA' : 'rgba(255,255,255,0.3)'} />
          : words ? <Words text={words} color={front} /> : null}
      </Pressable>
    );
    content = <>{bubble}{m.sharedPost ? <SharedPost id={m.sharedPost} onHold={onHold} /> : link ? <LinkCard url={link} onHold={onHold} /> : null}</>;
  }
  return (
    <View>
      {m.day && <T as="small" color={Ink.soft} style={s.day}>{m.day}</T>}
      <View style={[s.line, own && { justifyContent: 'flex-end' }, { marginTop: m.starts ? 14 : 3 }]}>
        {!own && <View style={{ width: 30 }}>{m.ends && (
          <Face size={30} face={{ initials: m.senderInitials, gradientIndex: m.senderGradient, avatarId: m.senderAvatarId, photoUri: m.senderPhotoUri }} />
        )}</View>}
        <View style={{ maxWidth: '76%', alignItems: own ? 'flex-end' : 'flex-start', gap: 4 }}>
          {!own && m.starts && <T as="small" color={Ink.soft} style={{ fontSize: 13, marginLeft: 14 }}>{m.senderName.split(' ')[0]}</T>}
          {content}
          {m.reactions.length > 0 && (
            <View style={[s.reactions, own && { justifyContent: 'flex-end' }]}>
              {m.reactions.map((r) => {
                const mine = Boolean(me && r.userIds.includes(me));
                return (
                  <Pressable key={r.emoji} accessibilityRole="button" accessibilityLabel={`${r.emoji} ${r.userIds.length}${mine ? ', yours' : ''}`} hitSlop={8}
                    onPress={() => onReact(mine ? null : r.emoji)} style={[s.reaction, mine && { borderColor: Ink.text }]}>
                    <T style={{ fontSize: 14, lineHeight: 19 }}>{r.emoji}</T>
                    {r.userIds.length > 1 && <T as="small" style={{ fontSize: 13 }}>{r.userIds.length}</T>}
                  </Pressable>
                );
              })}
            </View>
          )}
          {showTime && <T as="small" color={Ink.soft} style={{ fontSize: 13, marginHorizontal: 12 }}>{time(m.timestamp)}</T>}
        </View>
      </View>
    </View>
  );
}

export default function ChatScreen() {
  const { id, reply } = useLocalSearchParams<{ id: string; reply?: string }>();
  const { user } = useAuth();
  const { circles } = useCircles();
  const { messages, isLoading, error, sendMessage, removeMessage, hideSender, typing, sayTyping, react } = useMessages(id);
  const toast = useToast();
  const { actionsFor, safety } = useSafety(id, hideSender);
  const insets = useSafeAreaInsets();
  const circle = circles.find((c) => c.id === id);
  const rows = useMemo(() => group(messages).reverse(), [messages]);

  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [held, setHeld] = useState<ChatMessage | null>(null);
  const [replying, setReplying] = useState<ChatMessage | null>(null);
  const input = useRef<TextInput>(null);
  // Coming from Home with something to answer.
  const answered = useRef(false);
  useEffect(() => {
    const target = reply && !answered.current && messages.find((m) => m.id === reply);
    if (target) { answered.current = true; setReplying(target); setTimeout(() => input.current?.focus(), 300); }
  }, [reply, messages]);
  const [people, setPeople] = useState<AuthUser[]>([]);
  useEffect(() => { getCircleDetails(id).then((c) => setPeople(c.members)).catch(() => {}); }, [id]);
  const typers = typing.map((uid) => people.find((p) => p.id === uid)?.name.split(' ')[0]).filter(Boolean);
  const [photo, setPhoto] = useState<string | null>(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recordedMs, setRecordedMs] = useState<number | null>(null);
  const recording = recordedMs !== null;
  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const timer = setInterval(() => setRecordedMs(Date.now() - started), 250);
    return () => clearInterval(timer);
  }, [recording]);

  async function send() {
    const words = text.trim();
    if (!words || sending) return;
    const answering = replying;
    setText('');
    setReplying(null);
    setSending(true);
    try {
      await sendMessage(words, 'text', undefined, undefined, undefined, answering?.id);
    } catch {
      setText((now) => now || words); // give the words back
      setReplying(answering);
      toast.show('Not sent. Check your connection and try again.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function sendPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    setSending(true);
    try {
      const { id: mediaId } = await uploadMedia(asset.uri, asset.mimeType || 'image/jpeg', id);
      await sendMessage('', 'memory', undefined, mediaId);
    } catch (e: any) {
      toast.show(e?.message ?? 'Photo not sent. Try again.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function startRecording() {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) return toast.show('Allow microphone access in your settings first.', 'error');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordedMs(0);
    } catch {
      toast.show('Could not start recording. Try again.', 'error');
    }
  }

  async function stopRecording(keep: boolean) {
    const length = recordedMs ?? 0;
    setRecordedMs(null);
    setSending(keep);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      if (!keep) return;
      if (!recorder.uri || length < 1000) return toast.show('That was too short. Record for at least a second.', 'info');
      const { id: mediaId } = await uploadMedia(recorder.uri, 'audio/mp4', id);
      await sendMessage('', 'voice', undefined, mediaId, String(length));
    } catch {
      if (keep) toast.show('Voice note not sent. Try again.', 'error');
    } finally {
      setSending(false);
    }
  }

  async function removeHeld(target: ChatMessage) {
    try { await removeMessage(target.id); }
    catch (e: any) { toast.show(e?.message ?? 'Could not delete the message.', 'error'); }
  }

  const mine = held?.senderId === user?.id;
  async function reactHeld(target: ChatMessage, emoji: string | null) {
    setHeld(null);
    try { await react(target.id, emoji); }
    catch (e: any) { toast.show(e?.message ?? 'Could not react. Try again.', 'error'); }
  }
  const menu: Action[] | null = held && [
    { label: 'Reply', icon: 'arrow-undo-outline', onPress: () => { setReplying(held); setTimeout(() => input.current?.focus(), 250); } },
    ...(mine || circle?.canModerate ? [{ label: 'Delete for everyone', icon: 'trash-outline' as const, danger: true, onPress: () => removeHeld(held) }] : []),
    ...(mine ? [] : actionsFor({ userId: held.senderId, name: held.senderName.split(' ')[0], messageId: held.id })),
  ];

  const count = `${circle?.memberCount ?? ''} ${circle?.memberCount === 1 ? 'person' : 'people'}`;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: Ink.white }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <Backdrop circle={circle ?? {}} dim={0.42} />
      <View style={[s.head, { paddingTop: insets.top + 6 }]}>
        <IconButton icon="chevron-back" label="Back" back={Ink.glass} size={22} onPress={goBack} />
        <Pressable accessibilityRole="button" accessibilityLabel={`${circle?.name ?? 'Circle'}, plans and people`} onPress={() => router.push(`/circle/${id}/detail`)} style={s.title}>
          <Cluster faces={circle?.faces} size={44} edge="rgba(255,255,255,0.85)" />
          <View style={{ flex: 1 }}>
            <T as="label" numberOfLines={1} style={{ fontSize: 17 }}>{circle?.name ?? ''}</T>
            <T as="small" color={Ink.soft} style={{ fontSize: 13 }}>{typers.length ? `${typers.slice(0, 2).join(' and ')} ${typers.length === 1 ? 'is' : 'are'} typing…` : circle ? count : ''}</T>
          </View>
        </Pressable>
        <IconButton icon="calendar-outline" label="Plans" back={Ink.glass} size={21} onPress={() => router.push(`/circle/${id}/detail`)} />
      </View>

      <View style={{ flex: 1 }}>
        {isLoading ? <ActivityIndicator color={Ink.text} style={{ flex: 1 }} /> : rows.length === 0 ? (
          <View style={s.empty}>
            <T as="heading" style={{ textAlign: 'center' }}>{error ? 'Not connected' : circle?.memberCount === 1 ? "It's just you in here" : 'Say the first word'}</T>
            <T style={{ textAlign: 'center' }}>{error ?? (circle?.memberCount === 1 ? 'Invite your people, then get the conversation going.' : `Everyone in ${circle?.name ?? 'this circle'} will see it.`)}</T>
            {!error && circle?.memberCount === 1 && <Button label="Invite people" onPress={() => router.push({ pathname: '/circle/[id]/detail', params: { id, tab: 'People' } })} />}
          </View>
        ) : (
          <FlatList inverted data={rows} keyExtractor={(m) => m.id} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            renderItem={({ item }) => <Bubble m={item} own={item.senderId === user?.id} me={user?.id} onReact={(emoji) => reactHeld(item, emoji)} onPhoto={setPhoto}
              onHold={item.type !== 'deleted' && item.type !== 'moment' ? () => setHeld(item) : undefined} />} />
        )}
      </View>

      <View style={[s.dock, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {recording ? (
          <View style={[s.tools, { alignItems: 'center', paddingLeft: 10 }]}>
            <IconButton icon="trash-outline" label="Discard voice note" color={Ink.danger} onPress={() => stopRecording(false)} />
            <T as="label" style={{ flex: 1 }}>Recording {clock(recordedMs ?? 0)}</T>
            <IconButton icon="arrow-up" label="Send voice note" color={Ink.white} back={Ink.text} onPress={() => stopRecording(true)} />
          </View>
        ) : (
          <>
            {replying && (
              <View style={[s.tools, { alignItems: 'center', paddingLeft: 14, paddingBottom: 6 }]}>
                <View style={[s.quote, { flex: 1, borderLeftColor: Ink.text, marginBottom: 0 }]}>
                  <T as="small" style={{ fontFamily: Font.strong }}>Replying to {replying.senderId === user?.id ? 'yourself' : replying.senderName.split(' ')[0]}</T>
                  <T as="small" color={Ink.soft} numberOfLines={1}>{quoted(replying)}</T>
                </View>
                <IconButton icon="close" label="Cancel reply" size={20} onPress={() => setReplying(null)} />
              </View>
            )}
            {emoji && (
              <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false}>
                {EMOJI.map((e) => <Pressable key={e} accessibilityRole="button" onPress={() => setText((now) => now + e)} style={s.emoji}><T style={{ fontSize: 26, lineHeight: 32 }}>{e}</T></Pressable>)}
              </ScrollView>
            )}
            <View style={s.tools}>
              <IconButton icon="image-outline" label="Send a photo" onPress={sendPhoto} disabled={sending} />
              <View style={[s.box, glass]}>
                <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" ref={input} accessibilityLabel="Message" value={text} onChangeText={(next) => { setText(next); if (next) sayTyping(); }} multiline placeholder="Message" placeholderTextColor={Ink.soft}
                  style={s.input}
                  onKeyPress={(e: any) => { // On a computer, Enter sends and Shift+Enter adds a line
                    if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) { e.preventDefault(); send(); }
                  }} />
                <IconButton icon={emoji ? 'close-outline' : 'happy-outline'} label={emoji ? 'Hide emoji' : 'Emoji'} size={22} onPress={() => setEmoji(!emoji)} />
              </View>
              {sending ? <View style={s.wait}><ActivityIndicator color={Ink.text} /></View>
                : text.trim() ? <IconButton icon="arrow-up" label="Send" color={Ink.white} back={Ink.text} onPress={send} />
                  : <IconButton icon="mic-outline" label="Record a voice note" onPress={startRecording} />}
            </View>
          </>
        )}
      </View>

      <ActionMenu title={held?.text || (held?.type === 'voice' ? 'Voice note' : 'Photo')} actions={menu} onClose={() => setHeld(null)} top={held && (
        <View style={s.quick}>
          {QUICK.map((q) => {
            const mine = Boolean(user && held.reactions.find((r) => r.emoji === q)?.userIds.includes(user.id));
            return <Pressable key={q} accessibilityRole="button" accessibilityLabel={`React ${q}`} onPress={() => reactHeld(held, mine ? null : q)} style={[s.quickOne, mine && { backgroundColor: Ink.glass }]}><T style={{ fontSize: 27, lineHeight: 34 }}>{q}</T></Pressable>;
          })}
        </View>
      )} />
      {safety}

      <Modal visible={Boolean(photo)} transparent animationType="fade" onRequestClose={() => setPhoto(null)}>
        <View style={s.viewer}>
          {photo && <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="contain" />}
          <View style={{ position: 'absolute', top: insets.top + 12, right: 12 }}><IconButton icon="close" label="Close photo" color={Ink.white} back="rgba(0,0,0,0.5)" onPress={() => setPhoto(null)} /></View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 10,  },
  title: { flex: 1, marginLeft: 10, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  list: { paddingHorizontal: 14, paddingVertical: 14, width: '100%', maxWidth: 720, alignSelf: 'center' },
  day: { alignSelf: 'center', marginTop: 22, fontSize: 13 },
  line: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  bubble: { maxWidth: '100%', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 9 },
  quote: { borderLeftWidth: 3, paddingLeft: 9, marginBottom: 7, marginTop: 2 },
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 2 },
  reaction: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 8, borderRadius: 14, backgroundColor: 'rgba(29,27,33,0.85)', borderWidth: 1, borderColor: Ink.glassEdge },
  quick: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 8 },
  quickOne: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  moment: { flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 26, padding: 13, marginTop: 16, marginHorizontal: 6 },
  momentIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: Ink.text, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 236, height: 236, borderRadius: 20, backgroundColor: Ink.wash },
  gone: { borderWidth: 1, borderColor: Ink.glassEdge, borderRadius: 20, paddingHorizontal: 15, paddingVertical: 9 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 32 },
  dock: { paddingTop: 8, paddingHorizontal: 8 },
  tools: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, width: '100%', maxWidth: 720, alignSelf: 'center', minHeight: 48 },
  box: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', borderRadius: 23, paddingLeft: 17, paddingRight: 2, paddingVertical: 1 },
  input: { flex: 1, minHeight: 44, maxHeight: 130, paddingTop: 11, paddingBottom: 10, fontFamily: Font.regular, fontSize: 16, lineHeight: 22, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none', fieldSizing: 'content' } as any : null) },
  emoji: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  wait: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.96)' },
});
