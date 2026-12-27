import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, Confirm, Cover, Face, Field, glass, IconButton, T, OnPhoto } from './ui';
import Soundtrack from './Soundtrack';
import WhenPicker, { momentTimes } from './WhenPicker';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { createPlan, deletePlan, getCirclePlans, getPlanRsvps, Plan, PlanRsvp, rsvpPlan } from '../data/api';
import { useToast } from '../providers/ToastProvider';

export default function Plans({ id, view, isOwner, reload = 0, askSong = '', startAdding = false }: { id: string; view: 'plans' | 'moments'; isOwner: boolean; reload?: number; askSong?: string; startAdding?: boolean }) {
  const { user } = useAuth();
  const toast = useToast();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [rsvps, setRsvps] = useState<Record<string, PlanRsvp[]>>({});
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(startAdding);
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [when, setWhen] = useState<Date | null>(null);
  const [needed, setNeeded] = useState(2);
  const [busy, setBusy] = useState('');
  const [asking, setAsking] = useState(askSong); // the plan whose song box is open
  const [deleting, setDeleting] = useState<Plan | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await getCirclePlans(id);
      const answers = await Promise.all(list.map((p) => getPlanRsvps(p.id).catch(() => [])));
      setRsvps(Object.fromEntries(list.map((p, i) => [p.id, answers[i]])));
      setPlans(list);
      setFailed(false);
    } catch { setFailed(true); }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load, reload]));

  async function add() {
    if (!when) return;
    setBusy('new');
    try {
      await createPlan(id, {
        title, location: place, needed, ...momentTimes(when),
        date: when.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
        time: when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      });
      setTitle(''); setPlace(''); setWhen(null); setNeeded(2); setAdding(false);
      await load();
    } catch (e: any) {
      toast.show(e?.message ?? 'Plan not saved. Try again.', 'error');
    } finally { setBusy(''); }
  }
  async function answer(plan: Plan, status: 'in' | 'out' | 'maybe') {
    setBusy(plan.id);
    try {
      await rsvpPlan(plan.id, status);
      if (status === 'in' && !plan.songs.some((song) => song.userId === user?.id)) setAsking(plan.id);
      await load();
    }
    catch (e: any) { toast.show(e?.message ?? 'Answer not saved. Try again.', 'error'); }
    finally { setBusy(''); }
  }
  async function remove() {
    const plan = deleting;
    setDeleting(null);
    if (!plan) return;
    try { await deletePlan(plan.id); await load(); }
    catch (e: any) { toast.show(e?.message ?? 'Plan not deleted. Try again.', 'error'); }
  }

  if (failed) return <Button label="Could not load. Try again" kind="glass" onPress={load} />;
  if (!plans) return <ActivityIndicator color={Ink.text} style={{ marginTop: 30 }} />;

  if (view === 'moments') {
    const done = plans.filter((p) => p.phase === 'revealed' && p.photoCount > 0).reverse();
    if (done.length === 0) {
      return (
        <View style={s.empty}>
          <T as="heading">No Moments yet</T>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>Make a plan. On the day, everyone going shares one camera. The next morning, all the photos come out together and stay here.</T>
        </View>
      );
    }
    return (
      <View style={s.grid}>
        {done.map((p, i) => (
          <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`Watch ${p.title}`} onPress={() => router.push(`/moment/${p.id}`)}
            style={[s.tile, (i === 0 || done.length === 1) && { width: '100%', aspectRatio: 1.15 }]}>
            <Cover circle={{ coverUri: p.coverUri }} />
            <LinearGradient colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.88)']} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
            <OnPhoto><T as="heading" numberOfLines={2}>{p.title}</T>
            <T as="small" color={Ink.soft}>{p.date}, {p.photoCount} {p.photoCount === 1 ? 'photo' : 'photos'}</T></OnPhoto>
          </Pressable>
        ))}
      </View>
    );
  }

  const order = { open: 0, revealed: 2, waiting: 1, none: 1, missed: 3 };
  const shown = plans.filter((p) => p.phase !== 'missed' && !(p.phase === 'revealed' && (!p.photoCount || Date.now() - Date.parse(p.revealsAt!) > 3 * 86400000)))
    .sort((a, b) => order[a.phase] - order[b.phase]);
  return (
    <>
      {adding ? (
        <View style={[s.card, glass]}>
          <Field label="What's the plan?" value={title} onChangeText={setTitle} placeholder="Barbecue" autoFocus maxLength={80} />
          <WhenPicker value={when} onChange={setWhen} />
          <Field label="Where?" value={place} onChangeText={setPlace} placeholder="Sam’s place" maxLength={60} />
          <View style={s.line}>
            <View style={{ flex: 1 }}>
              <T as="label">It's on when {needed} {needed === 1 ? 'person is' : 'people are'} going</T>
              <T as="small" color={Ink.soft}>Counting you. Then the shared camera opens on the day.</T>
            </View>
            <IconButton icon="remove" label="Fewer people" back={Ink.glass} disabled={needed <= 1} onPress={() => setNeeded(needed - 1)} />
            <IconButton icon="add" label="More people" back={Ink.glass} disabled={needed >= 50} onPress={() => setNeeded(needed + 1)} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Cancel" kind="glass" onPress={() => setAdding(false)} style={{ flex: 1 }} />
            <Button label="Add plan" busy={busy === 'new'} disabled={!title.trim() || !when} onPress={add} style={{ flex: 1 }} />
          </View>
        </View>
      ) : <Button label="New plan" icon="add" onPress={() => setAdding(true)} />}

      {shown.length === 0 && !adding && (
        <View style={s.empty}>
          <T as="heading">Nothing planned yet</T>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>Add a plan and see who's in. On the day, you all share one camera.</T>
        </View>
      )}
      {shown.map((plan) => {
        const all = rsvps[plan.id] ?? [];
        const mine = all.find((r) => r.user_id === user?.id)?.status ?? (user && plan.memberIds.includes(user.id) ? 'in' : undefined);
        const going = all.filter((r) => r.status === 'in');
        const count = plan.memberIds.filter(Boolean).length;
        const short = plan.needed - count;
        return (
          <View key={plan.id} style={[s.card, glass]}>
            <View style={s.line}>
              <View style={{ flex: 1, gap: 2 }}>
                <T as="heading">{plan.title}</T>
                <T as="label">{[plan.date, plan.time].filter(Boolean).join(', ')}</T>
                {plan.location ? <T color={Ink.soft}>{plan.location}</T> : null}
              </View>
              {(plan.createdBy === user?.id || isOwner) && <IconButton icon="trash-outline" label={`Delete ${plan.title}`} size={19} color={Ink.soft} onPress={() => setDeleting(plan)} />}
            </View>
            {plan.phase === 'open' && (
              <Pressable accessibilityRole="button" accessibilityLabel="Open the shared camera" onPress={() => router.push(`/moment/${plan.id}`)} style={({ pressed }) => [s.camera, pressed && { opacity: 0.85 }]}>
                <Ionicons name="camera" size={26} color={Ink.white} />
                <View style={{ flex: 1 }}>
                  <T as="label" color={Ink.white}>The camera is open</T>
                  <T as="small" color={Ink.quote}>{plan.photoCount ? `${plan.photoCount} ${plan.photoCount === 1 ? 'photo' : 'photos'} sealed inside` : 'Take the first photo'}</T>
                </View>
                <Ionicons name="chevron-forward" size={18} color={Ink.white} />
              </Pressable>
            )}
            {plan.phase === 'revealed' && <Button label="Watch the photos" icon="play" onPress={() => router.push(`/moment/${plan.id}`)} />}
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {going.slice(0, 5).map((r, i) => <View key={r.user_id} style={{ marginLeft: i ? -8 : 0 }}><Face face={{ initials: r.initials, gradientIndex: r.gradient_index, avatarId: r.avatar_id ?? undefined, photoUri: r.photoUri }} size={32} edge={Ink.white} /></View>)}
              <T as="small" color={Ink.soft} style={{ marginLeft: going.length ? 8 : 0 }}>
                {plan.phase === 'revealed' ? `${count} went` : short > 0 ? `${count} in, ${short} more and it's on` : `${count} in, it's on`}
              </T>
            </View>
            {plan.phase !== 'revealed' && (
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
            )}
            <Soundtrack planId={plan.id} songs={plan.songs} me={user?.id} canAdd={mine === 'in' && plan.phase !== 'revealed'} asking={asking === plan.id}
              onAsk={(open) => setAsking(open ? plan.id : '')} onChange={load} />
          </View>
        );
      })}
      <Confirm open={Boolean(deleting)} title={`Delete ${deleting?.title}?`} action="Delete" onYes={remove} onNo={() => setDeleting(null)}
        text={deleting?.photoCount ? 'Its photos will be deleted for everyone too. You cannot undo this.' : 'Everyone will stop seeing it.'} />
    </>
  );
}

const s = StyleSheet.create({
  card: { gap: 14, borderRadius: 30, padding: 18 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  empty: { alignItems: 'center', gap: 6, padding: 20 },
  camera: { flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: Ink.text, borderRadius: 22, paddingVertical: 13, paddingHorizontal: 16 },
  answers: { flexDirection: 'row', borderRadius: 30, padding: 4 },
  answer: { flex: 1, minHeight: 54, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48.4%', aspectRatio: 0.8, borderRadius: 28, overflow: 'hidden', justifyContent: 'flex-end', padding: 16, gap: 2, borderWidth: 1, borderColor: Ink.glassEdge },
});
