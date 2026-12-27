import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Action, ActionMenu, Backdrop, Button, Confirm, Cover, glass, Face, Field, goBack, IconButton, T, OnPhoto } from '../../../components/ui';
import { Font, Ink } from '../../../constants/theme';
import {
  addCircleMember, AuthUser, Member, removeMember, CircleDetails, deleteCircle, CircleStars, getCircleDetails, getHome, getStars, Home, setStarsOff,
  inviteLinkFor, searchUsers, setListing, setModerator,
} from '../../../data/api';
import { useAuth } from '../../../contexts/AuthContext';
import { editPhoto } from '../../../lib/photoEditor';
import { startPost } from '../../../lib/startPhoto';
import { useCircles } from '../../../hooks/useCircles';
import Pull from '../../../components/Pull';
import JoinAsks from '../../../components/JoinAsks';
import { GOLD, StarCard } from '../../../components/Stars';
import WhosFree from '../../../components/WhosFree';
import Plans from '../../../components/Plans';
import Toggle from '../../../components/Toggle';
import { useMessagePerson } from '../../../hooks/useDirects';
import { plainLinks } from '../../../lib/ago';
import { useSafety } from '../../../hooks/useSafety';
import { useToast } from '../../../providers/ToastProvider';

const asFace = (u: AuthUser) => ({ initials: u.initials, gradientIndex: u.gradientIndex, avatarId: u.avatarId, photoUri: u.photoUri });

export default function CircleScreen() {
  const { id, tab: startTab, song, adding } = useLocalSearchParams<{ id: string; tab?: string; song?: string; adding?: string }>();
  const { circles, refresh } = useCircles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const toast = useToast();
  const [moreOpen, setMoreOpen] = useState(false);
  const [tab, setTab] = useState(startTab === 'People' || startTab === 'Moments' ? startTab : 'Plans');
  const [details, setDetails] = useState<CircleDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const circle = circles.find((c) => c.id === id) ?? details;
  const members = details?.members ?? [];
  const { user } = useAuth();
  const me = members.find((m) => m.id === user?.id);
  const [about, setAbout] = useState<Member | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [promoting, setPromoting] = useState<Member | null>(null);
  const { actionsFor, safety } = useSafety(id, refresh);
  const { message } = useMessagePerson();
  const menu: Action[] | null = about && [
    { label: 'Message', icon: 'chatbubble-outline', onPress: () => message({ circleId: id, userId: about.id }) },
    ...actionsFor({ userId: about.id, name: about.name.split(' ')[0] }),
    ...(details?.isOwner ? [{ label: about.isModerator ? 'Stop being a moderator' : 'Make a moderator', icon: about.isModerator ? 'shield-outline' as const : 'shield-checkmark-outline' as const, onPress: () => (about.isModerator ? promote(about, false) : setPromoting(about)) }] : []),
    ...(details?.isOwner || (details?.canModerate && !about.isOwner && !about.isModerator) ? [{ label: 'Remove from circle', icon: 'person-remove-outline' as const, danger: true, onPress: () => setRemoving(about) }] : []),
  ];

  async function promote(member: Member, moderator: boolean) {
    setPromoting(null);
    try {
      await setModerator(id, member.id, moderator);
      toast.show(moderator ? `${member.name} is now a moderator` : `${member.name} is a member again`, 'success');
      load();
    } catch (e: any) { toast.show(e?.message ?? 'Not saved. Try again.', 'error'); }
  }
  async function remove() {
    const target = removing;
    setRemoving(null);
    if (!target) return;
    try {
      await removeMember(id, target.id);
      toast.show(`${target.name} was removed`, 'success');
      load();
      refresh();
    } catch (e: any) {
      toast.show(e?.message ?? 'Could not remove them. Try again.', 'error');
    }
  }

  const load = useCallback(() => {
    setFailed(false);
    return getCircleDetails(id).then((d) => { setDetails(d); return true; }).catch(() => { setFailed(true); return false; });
  }, [id]);
  const [tick, setTick] = useState(0);
  const [free, setFree] = useState<Home | null>(null); // who said they are free, here
  const loadFree = useCallback(() => getHome().then((h) => setFree({ ...h, free: h.free.filter((f) => f.circleId === id), plans: [] })).catch(() => {}), [id]);
  const unread = circle?.unreadCount ?? 0;
  const [stars, setStars] = useState<CircleStars | null>(null);
  const loadStars = useCallback(() => getStars(id).then(setStars).catch(() => {}), [id]);
  useFocusEffect(useCallback(() => { load(); loadFree(); loadStars(); }, [load, loadFree, loadStars])); // also after changing your profile here

  async function leave() {
    setBusy(true);
    try {
      await deleteCircle(id);
      await refresh();
      router.replace('/(tabs)/home');
    } catch (e: any) {
      toast.show(e?.message ?? 'That did not work. Try again.', 'error');
    } finally {
      setBusy(false);
      setLeaving(false);
    }
  }

  // Everyone in one picture, framed with the circle's name, then on to a new post.
  async function groupPhoto() {
    if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) return toast.show('Allow camera access in your settings first.', 'error');
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled) return;
    const done = await editPhoto([result.assets[0].uri], { circle: circle?.name }, 'frames');
    if (!done) return;
    startPost({ circle: id, photo: done as ImagePicker.ImagePickerAsset });
  }

  const owner = Boolean(circle?.isOwner), runs = Boolean(details?.canModerate);
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={circle} dim={0.6} />
      <Pull under onRefresh={() => { setTick((n) => n + 1); refresh(); loadFree(); loadStars(); return load(); }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={{ height: Math.min(460, height * 0.52) }}>
          <Cover circle={circle} />
          <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0.35)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0.6)', 'rgba(10,8,14,0.9)']} locations={[0, 0.35, 0.78, 1]} style={StyleSheet.absoluteFill} />
          <OnPhoto><View style={[s.heroBar, { paddingTop: insets.top + 8 }]}>
            <IconButton icon="chevron-back" label="Back" size={22} back="rgba(10,8,14,0.45)" onPress={goBack} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconButton icon="camera-outline" label="Change cover photo" size={21} back="rgba(10,8,14,0.45)" onPress={() => router.push({ pathname: '/modal/cover', params: { id } })} />
              <IconButton icon="musical-notes-outline" label="Playlist" size={20} back="rgba(10,8,14,0.45)" onPress={() => router.push(`/music/${id}`)} />
              {circle && <IconButton icon="ellipsis-horizontal" label="More" size={21} back="rgba(10,8,14,0.45)" onPress={() => setMoreOpen(true)} />}
            </View>
          </View>
          <View style={s.heroWords}>
            <T as="title" style={{ textAlign: 'center', fontSize: 38, lineHeight: 41 }}>{circle?.name ?? ''}</T>
            <T color={Ink.soft}>{circle ? `${circle.memberCount} ${circle.memberCount === 1 ? 'person' : 'people'}` : ''}</T>
          </View></OnPhoto>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Chat${unread ? `, ${unread} new` : ''}`} onPress={() => router.push(`/circle/${id}/chat`)} style={({ pressed }) => [s.chat, pressed && { opacity: 0.85 }]}>
          <View style={s.bubble}><Ionicons name="chatbubble" size={21} color={Ink.white} /></View>
          <View style={{ flex: 1 }}>
            <T as="label" style={{ fontSize: 17 }}>Chat</T>
            <T numberOfLines={1} color={unread ? Ink.text : Ink.soft} style={{ fontSize: 15, lineHeight: 20 }}>{circle?.lastMessage ? plainLinks(circle.lastMessage) : 'Say the first word'}</T>
          </View>
          {unread ? <View style={s.count}><T color={Ink.on} style={{ fontSize: 13, lineHeight: 17, fontFamily: Font.strong }}>{unread > 99 ? '99+' : unread}</T></View> : <Ionicons name="chevron-forward" size={20} color={Ink.soft} />}
        </Pressable>
        {stars?.card && (
          <Pressable accessibilityRole="button" accessibilityLabel={`Today’s stars: ${stars.card.line} See everyone’s`} onPress={() => router.push(`/stars/${id}`)} style={({ pressed }) => [s.stars, pressed && { opacity: 0.85 }]}>
            <StarCard sign={stars.card.sign} title="Today’s stars" line={stars.card.line}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {stars.card.people.slice(0, 5).map((p, i) => <View key={p.id} style={{ marginLeft: i ? -9 : 0 }}><Face face={p.face} size={32} edge={Ink.raised} /></View>)}
                <T as="label" color={GOLD} style={{ flex: 1, textAlign: 'right', fontSize: 15 }}>See everyone’s</T>
                <Ionicons name="chevron-forward" size={17} color={GOLD} />
              </View>
            </StarCard>
          </Pressable>
        )}
        <View style={[s.tabs, glass]}>
          {['Plans', 'Moments', 'People'].map((name) => (
            <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === name }} onPress={() => setTab(name)}
              style={[s.tab, tab === name && { backgroundColor: Ink.text }]}>
              <T as="label" color={tab === name ? Ink.white : Ink.text}>{name}</T>
            </Pressable>
          ))}
        </View>
        <View style={s.body}>
          {tab === 'Moments' && <Button label="Take a group photo" icon="camera-outline" onPress={groupPhoto} />}
          {tab === 'Plans' && free && <WhosFree free={free.free} onChange={() => { setTick((n) => n + 1); return loadFree(); }} />}
          {tab !== 'People' ? <Plans id={id} view={tab === 'Moments' ? 'moments' : 'plans'} isOwner={owner} reload={tick} askSong={song} startAdding={Boolean(adding)} /> : (
            <>
              {me && (
                <Pressable accessibilityRole="button" accessibilityLabel="Change who you are here" onPress={() => router.push({ pathname: '/modal/circle-profile', params: { id } })}
                  style={({ pressed }) => [s.card, glass, s.me, pressed && { opacity: 0.8 }]}>
                  <Face face={asFace(me)} size={56} />
                  <View style={{ flex: 1 }}>
                    <T as="heading" numberOfLines={1}>You're {me.name} here</T>
                    <T as="small" color={Ink.soft}>{me.hasCircleProfile ? 'Only this circle sees this name and photo.' : 'Use a different name and photo for this circle.'}</T>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={Ink.soft} />
                </Pressable>
              )}
              {runs && <JoinAsks key={tick} circleId={id} onAnswered={() => { load(); refresh(); }} />}
              <Invite id={id} name={circle?.name ?? ''} token={details?.inviteToken} memberIds={members.map((m) => m.id)} />
              {owner && details && <Listing id={id} listed={Boolean(details.listed)} about={details.about ?? ''} />}
              {runs && stars && (
                <View style={[s.card, glass]}>
                  <Toggle label="Today’s stars" on={!stars.off} note="A funny card each day, about people here who picked a star sign."
                    onChange={async (on) => { setStars({ ...stars, off: !on }); try { await setStarsOff(id, !on); } catch (e: any) { toast.show(e?.message ?? 'Not saved. Try again.', 'error'); } loadStars(); }} />
                </View>
              )}
              <View style={[s.card, glass]}>
                <T as="heading">Who's here</T>
                {failed && <Button label="Could not load. Try again" kind="glass" onPress={load} />}
                {!details && !failed && <ActivityIndicator color={Ink.text} />}
                {members.map((m) => (
                  <Person key={m.id} user={m} note={m.isOwner ? 'Started this circle' : m.isModerator ? 'Moderator' : undefined}>
                    {m.id !== user?.id && <IconButton icon="ellipsis-horizontal" label={`Options for ${m.name}`} size={20} onPress={() => setAbout(m)} />}
                  </Person>
                ))}
              </View>
              <Pressable accessibilityRole="button" onPress={() => setLeaving(true)} style={{ minHeight: 48, justifyContent: 'center' }}>
                <T as="label" color={Ink.danger}>{owner ? 'Delete circle' : 'Leave circle'}</T>
              </Pressable>
            </>
          )}
        </View>
      </ScrollView>
      </Pull>
      <ActionMenu title={circle?.name ?? ''} onClose={() => setMoreOpen(false)} actions={moreOpen ? [
        { label: 'Invite people', icon: 'person-add-outline', onPress: () => setTab('People') },
        { label: 'Your name and photo here', icon: 'person-circle-outline', onPress: () => router.push({ pathname: '/modal/circle-profile', params: { id } }) },
        { label: owner ? 'Delete circle' : 'Leave circle', icon: owner ? 'trash-outline' : 'exit-outline', danger: true, onPress: () => setLeaving(true) },
      ] : null} />
      <ActionMenu title={about?.name ?? ''} actions={menu} onClose={() => setAbout(null)} />
      {safety}
      <Confirm open={Boolean(promoting)} title={`Make ${promoting?.name.split(' ')[0]} a moderator?`} action="Yes, make them" safe onYes={() => promote(promoting!, true)} onNo={() => setPromoting(null)}
        text="They can let people in, remove members and delete anyone’s messages here. You can take it back any time." />
      <Confirm open={Boolean(removing)} title={`Remove ${removing?.name}?`} action="Remove" onYes={remove} onNo={() => setRemoving(null)}
        text="They will stop seeing this circle, and the old invite link will stop working." />
      <Confirm open={leaving} busy={busy} onNo={() => setLeaving(false)} onYes={leave} action={owner ? 'Delete' : 'Leave'}
        title={owner ? `Delete ${circle?.name}?` : `Leave ${circle?.name}?`}
        text={owner ? 'Every message, photo and plan will be gone for everyone. You cannot undo this.' : 'You will stop seeing its messages. You need a new invite to come back.'} />
    </View>
  );
}

// Off unless the owner turns it on: then strangers can find the circle and ask, and the owner answers.
function Listing({ id, listed, about }: { id: string; listed: boolean; about: string }) {
  const toast = useToast();
  const [on, setOn] = useState(listed);
  const [words, setWords] = useState(about);
  const [saved, setSaved] = useState(about);
  const [busy, setBusy] = useState(false);
  async function save(next: boolean, text: string) {
    setBusy(true);
    try { await setListing(id, next, text.trim()); setOn(next); setSaved(text.trim()); if (next && text.trim() !== saved) toast.show('Saved', 'success'); }
    catch (e: any) { toast.show(e?.message ?? 'Not saved. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <View style={[s.card, glass]}>
      <Toggle label="Let people find this circle" disabled={busy} on={on} onChange={(next) => save(next, words)}
        note={on ? 'Anyone can see its name, photo and how many people are in it, and ask to join. You and your moderators decide who gets in.' : 'Off: only people you invite know it exists.'} />
      {on && <Field label="What is it about?" value={words} onChangeText={setWords} maxLength={140} placeholder="A hike every other Saturday" />}
      {on && words.trim() !== saved && <Button label="Save" busy={busy} onPress={() => save(true, words)} />}
    </View>
  );
}

function Person({ user, note, children }: { user: AuthUser; note?: string; children?: React.ReactNode }) {
  const line = [user.username, note].filter(Boolean).join(', ');
  return (
    <View style={s.person}>
      <Face face={asFace(user)} size={48} />
      <View style={{ flex: 1 }}>
        <T as="label" numberOfLines={1}>{user.name}</T>
        {line ? <T as="small" color={Ink.soft} numberOfLines={1}>{line}</T> : null}
      </View>
      {children}
    </View>
  );
}

function Invite({ id, name, token, memberIds }: { id: string; name: string; token?: string; memberIds: string[] }) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<AuthUser[] | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const link = token ? inviteLinkFor(token) : null;

  useEffect(() => {
    const q = query.trim();
    if (q.replace('@', '').length < 2) return setFound(null);
    let live = true;
    const timer = setTimeout(() => searchUsers(q).then((r) => live && setFound(r)).catch(() => live && setFound([])), 350);
    return () => { live = false; clearTimeout(timer); };
  }, [query]);

  async function share() {
    const message = `Join ${name} on Choomi: ${link}`;
    try {
      await Share.share({ message });
    } catch (e: any) {
      if (e?.name === 'AbortError') return; // they closed the share sheet
      try { await (navigator as any).clipboard.writeText(link); toast.show('Link copied', 'success'); }
      catch { toast.show('Press and hold the link to copy it.', 'info'); }
    }
  }
  async function invite(user: AuthUser) {
    setBusy(user.id);
    try {
      await addCircleMember(id, user.username);
      setSent((prev) => [...prev, user.id]);
    } catch (e: any) {
      toast.show(e?.message ?? 'Invite not sent. Try again.', 'error');
    } finally {
      setBusy('');
    }
  }
  return (
    <View style={[s.card, glass]}>
      <T as="heading">Invite people</T>
      {link && <T as="small" color={Ink.soft} selectable>{link}</T>}
      <Button label="Share invite link" icon="share-outline" onPress={share} disabled={!link} />
      <T as="small" color={Ink.soft}>The link works for up to 7 days.</T>
      <Field label="Or find them by username" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} placeholder="@username" />
      {found?.length === 0 && <T as="small" color={Ink.soft}>Nobody has that username. Share the link instead.</T>}
      {found?.map((user) => (
        <Person key={user.id} user={user}>
          {memberIds.includes(user.id) ? <T as="small" color={Ink.soft}>Already here</T>
            : sent.includes(user.id) ? <T as="small" color={Ink.soft}>Invited</T>
              : <Button label="Invite" busy={busy === user.id} onPress={() => invite(user)} style={{ minHeight: 44, paddingHorizontal: 18 }} />}
        </Person>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  heroBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 },
  heroWords: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 4, paddingHorizontal: 24, paddingBottom: 20 },
  chat: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 68, marginHorizontal: 16, marginTop: 10, marginBottom: 14, padding: 10, paddingRight: 16, borderRadius: 34, backgroundColor: Ink.slab },
  stars: { marginHorizontal: 16, marginBottom: 14 },
  bubble: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.text },
  count: { minWidth: 26, height: 26, borderRadius: 13, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.accent },
  tabs: { flexDirection: 'row', alignSelf: 'center', borderRadius: 27, padding: 4 },
  tab: { minHeight: 44, minWidth: 104, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 14, width: '100%', maxWidth: 600, alignSelf: 'center' },
  card: { gap: 14, borderRadius: 30, padding: 18 },
  me: { flexDirection: 'row', alignItems: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
});
