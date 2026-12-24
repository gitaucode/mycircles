import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Action, ActionMenu, Backdrop, Button, Confirm, Cover, glass, Face, Field, goBack, IconButton, T } from '../../../components/ui';
import { Ink } from '../../../constants/theme';
import {
  addCircleMember, AuthUser, Member, removeMember, CircleDetails, createPlan, deleteCircle, getCircleDetails, getCirclePlans, getPlanRsvps,
  inviteLinkFor, setCircleCover, Plan, PlanRsvp, rsvpPlan, searchUsers,
} from '../../../data/api';
import { useAuth } from '../../../contexts/AuthContext';
import { useCircles } from '../../../hooks/useCircles';
import { useSafety } from '../../../hooks/useSafety';
import { useToast } from '../../../providers/ToastProvider';

const asFace = (u: AuthUser) => ({ initials: u.initials, gradientIndex: u.gradientIndex, avatarId: u.avatarId, photoUri: u.photoUri });

export default function CircleScreen() {
  const { id, tab: startTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { circles, refresh } = useCircles();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const toast = useToast();
  const [tab, setTab] = useState(startTab === 'People' ? 'People' : 'Plans');
  const [details, setDetails] = useState<CircleDetails | null>(null);
  const [failed, setFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [painting, setPainting] = useState(false);
  const circle = circles.find((c) => c.id === id) ?? details;
  const members = details?.members ?? [];
  const { user } = useAuth();
  const me = members.find((m) => m.id === user?.id);
  const [about, setAbout] = useState<Member | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const { actionsFor, safety } = useSafety(id, refresh);
  const menu: Action[] | null = about && [
    ...actionsFor({ userId: about.id, name: about.name.split(' ')[0] }),
    ...(details?.isOwner ? [{ label: 'Remove from circle', icon: 'person-remove-outline' as const, danger: true, onPress: () => setRemoving(about) }] : []),
  ];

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
    getCircleDetails(id).then(setDetails).catch(() => setFailed(true));
  }, [id]);
  useFocusEffect(load); // also after changing your profile here

  async function changeCover() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 5], quality: 0.8 });
    if (result.canceled) return;
    setPainting(true);
    try {
      setDetails(await setCircleCover(id, result.assets[0].uri));
      await refresh();
    } catch (e: any) {
      toast.show(e?.message ?? 'Cover not saved. Try again.', 'error');
    } finally {
      setPainting(false);
    }
  }

  async function leave() {
    setBusy(true);
    try {
      await deleteCircle(id);
      await refresh();
      router.replace('/(tabs)/circles');
    } catch (e: any) {
      toast.show(e?.message ?? 'That did not work. Try again.', 'error');
    } finally {
      setBusy(false);
      setLeaving(false);
    }
  }

  const owner = Boolean(circle?.isOwner);
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={circle} dim={0.6} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <View style={{ height: Math.min(460, height * 0.52) }}>
          <Cover circle={circle} />
          <LinearGradient pointerEvents="none" colors={['rgba(10,8,14,0.35)', 'rgba(10,8,14,0)', 'rgba(10,8,14,0.6)', 'rgba(10,8,14,0.9)']} locations={[0, 0.35, 0.78, 1]} style={StyleSheet.absoluteFill} />
          <View style={[s.heroBar, { paddingTop: insets.top + 8 }]}>
            <IconButton icon="chevron-back" label="Back" size={22} back="rgba(10,8,14,0.45)" onPress={goBack} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconButton icon={painting ? 'hourglass-outline' : 'camera-outline'} label="Change cover photo" size={21} back="rgba(10,8,14,0.45)" disabled={painting} onPress={changeCover} />
              <IconButton icon="chatbubble-outline" label="Open chat" size={20} back="rgba(10,8,14,0.45)" onPress={() => router.replace(`/circle/${id}/chat`)} />
            </View>
          </View>
          <View style={s.heroWords}>
            <T as="title" style={{ textAlign: 'center', fontSize: 38, lineHeight: 41 }}>{circle?.name ?? ''}</T>
            <T color={Ink.soft}>{circle ? `${circle.memberCount} ${circle.memberCount === 1 ? 'person' : 'people'}` : ''}</T>
          </View>
        </View>
        <View style={[s.tabs, glass]}>
          {['Plans', 'People'].map((name) => (
            <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === name }} onPress={() => setTab(name)}
              style={[s.tab, tab === name && { backgroundColor: Ink.text }]}>
              <T as="label" color={tab === name ? Ink.white : Ink.text}>{name}</T>
            </Pressable>
          ))}
        </View>
        <View style={s.body}>
          {tab === 'Plans' ? <Plans id={id} /> : (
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
              <Invite id={id} name={circle?.name ?? ''} token={details?.inviteToken} memberIds={members.map((m) => m.id)} />
              <View style={[s.card, glass]}>
                <T as="heading">Who's here</T>
                {failed && <Button label="Could not load. Try again" kind="glass" onPress={load} />}
                {!details && !failed && <ActivityIndicator color={Ink.text} />}
                {members.map((m) => (
                  <Person key={m.id} user={m} note={m.isOwner ? 'Started this circle' : undefined}>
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
      <ActionMenu title={about?.name ?? ''} actions={menu} onClose={() => setAbout(null)} />
      {safety}
      <Confirm open={Boolean(removing)} title={`Remove ${removing?.name}?`} action="Remove" onYes={remove} onNo={() => setRemoving(null)}
        text="They will stop seeing this circle, and the old invite link will stop working." />
      <Confirm open={leaving} busy={busy} onNo={() => setLeaving(false)} onYes={leave} action={owner ? 'Delete' : 'Leave'}
        title={owner ? `Delete ${circle?.name}?` : `Leave ${circle?.name}?`}
        text={owner ? 'Every message, photo and plan will be gone for everyone. You cannot undo this.' : 'You will stop seeing its messages. You need a new invite to come back.'} />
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
    const message = `Join ${name} on My Circles: ${link}`;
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
      <Field label="Or find them by username" value={query} onChangeText={setQuery} autoCapitalize="none" autoCorrect={false} placeholder="@wanjiku" />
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

function Plans({ id }: { id: string }) {
  const { user } = useAuth();
  const toast = useToast();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [rsvps, setRsvps] = useState<Record<string, PlanRsvp[]>>({});
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: '', date: '', time: '', location: '' });
  const [busy, setBusy] = useState('');
  const set = (key: keyof typeof draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const load = useCallback(async () => {
    try {
      const list = await getCirclePlans(id);
      const answers = await Promise.all(list.map((p) => getPlanRsvps(p.id).catch(() => [])));
      setRsvps(Object.fromEntries(list.map((p, i) => [p.id, answers[i]])));
      setPlans([...list].reverse());
      setFailed(false);
    } catch { setFailed(true); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setBusy('new');
    try {
      await createPlan(id, draft);
      setDraft({ title: '', date: '', time: '', location: '' });
      setAdding(false);
      await load();
    } catch (e: any) {
      toast.show(e?.message ?? 'Plan not saved. Try again.', 'error');
    } finally { setBusy(''); }
  }
  async function answer(plan: Plan, status: 'in' | 'out' | 'maybe') {
    setBusy(plan.id);
    try { await rsvpPlan(plan.id, status); await load(); }
    catch (e: any) { toast.show(e?.message ?? 'Answer not saved. Try again.', 'error'); }
    finally { setBusy(''); }
  }

  if (failed) return <Button label="Could not load plans. Try again" kind="glass" onPress={load} />;
  if (!plans) return <ActivityIndicator color={Ink.text} style={{ marginTop: 30 }} />;
  return (
    <>
      {adding ? (
        <View style={[s.card, glass]}>
          <Field label="What's the plan?" value={draft.title} onChangeText={set('title')} placeholder="Nyama choma" autoFocus maxLength={80} />
          <Field label="Day" value={draft.date} onChangeText={set('date')} placeholder="Saturday 2 January" maxLength={40} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 2 }}><Field label="Time" value={draft.time} onChangeText={set('time')} placeholder="3pm" maxLength={20} /></View>
            <View style={{ flex: 3 }}><Field label="Place" value={draft.location} onChangeText={set('location')} placeholder="Kenyatta Market" maxLength={60} /></View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Cancel" kind="glass" onPress={() => setAdding(false)} style={{ flex: 1}} />
            <Button label="Add plan" busy={busy === 'new'} disabled={!draft.title.trim() || !draft.date.trim()} onPress={add} style={{ flex: 1 }} />
          </View>
        </View>
      ) : <Button label="New plan" icon="add" onPress={() => setAdding(true)} />}

      {plans.length === 0 && !adding && (
        <View style={{ alignItems: 'center', gap: 6, padding: 20 }}>
          <T as="heading">Nothing planned yet</T>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>Add a plan and everyone can say if they're in.</T>
        </View>
      )}
      {plans.map((plan) => {
        const all = rsvps[plan.id] ?? [];
        // Whoever made the plan counts as in, even before they tap anything.
        const mine = all.find((r) => r.user_id === user?.id)?.status ?? (user && plan.memberIds.includes(user.id) ? 'in' : undefined);
        const going = all.filter((r) => r.status === 'in');
        const count = plan.memberIds.filter(Boolean).length;
        return (
          <View key={plan.id} style={[s.card, glass]}>
            <View style={{ gap: 3 }}>
              <T as="heading">{plan.title}</T>
              <T as="label">{[plan.date, plan.time].filter(Boolean).join(', ')}</T>
              {plan.location ? <T color={Ink.soft}>{plan.location}</T> : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {going.slice(0, 5).map((r, i) => <View key={r.user_id} style={{ marginLeft: i ? -8 : 0 }}><Face face={{ initials: r.initials, gradientIndex: r.gradient_index, avatarId: r.avatar_id ?? undefined, photoUri: r.photoUri }} size={32} edge={Ink.white} /></View>)}
              <T as="small" color={Ink.soft} style={{ marginLeft: going.length ? 8 : 0 }}>{count === 0 ? 'Nobody is in yet' : `${count} in`}</T>
            </View>
            <View style={[s.answers, glass]}>
              {([['in', 'Going', 'checkmark-circle'], ['out', 'Not going', 'close-circle'], ['maybe', 'Maybe', 'help-circle']] as const).map(([value, label, icon]) => {
                const on = mine === value;
                return (
                  <Pressable key={value} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} disabled={busy === plan.id}
                    onPress={() => answer(plan, value)} style={[s.answer, on && { backgroundColor: Ink.text }]}>
                    <Ionicons name={icon} size={18} color={on ? (value === 'in' ? '#178A45' : Ink.white) : Ink.soft} />
                    <T as="label" color={on ? (value === 'in' ? '#157A3E' : Ink.white) : Ink.text} style={{ fontSize: 14 }}>{label}</T>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </>
  );
}

const s = StyleSheet.create({
  heroBar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 },
  heroWords: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 4, paddingHorizontal: 24, paddingBottom: 20 },
  tabs: { flexDirection: 'row', alignSelf: 'center', borderRadius: 27, padding: 4 },
  tab: { minHeight: 44, minWidth: 128, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 14, width: '100%', maxWidth: 600, alignSelf: 'center' },
  card: { gap: 14, borderRadius: 30, padding: 18 },
  me: { flexDirection: 'row', alignItems: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  answers: { flexDirection: 'row', borderRadius: 30, padding: 4 },
  answer: { flex: 1, minHeight: 54, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 1 },
});
