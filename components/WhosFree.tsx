import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Face, T } from './ui';
import { Font, Ink } from '../constants/theme';
import { joinFree, StoryItem } from '../data/api';
import { soon } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

// Who in this circle said they are free. Once enough people are in it becomes a plan, and the plan is shown instead.
export default function WhosFree({ free, onChange }: { free: StoryItem[]; onChange: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  async function join(f: StoryItem) {
    setBusy(f.id);
    try { const { planId } = await joinFree(f.id, f.circleId, true); if (planId) toast.show("It's on! You have a plan.", 'success'); await onChange(); }
    catch (e: any) { toast.show(e?.message ?? 'That did not work. Try again.', 'error'); } finally { setBusy(''); }
  }
  const list = free.filter((f) => !f.free!.planId);
  if (!list.length) return null;
  return (
    <View style={s.card}>
      {list.map((f) => (
        <View key={f.id} style={s.row}>
          <Face face={f.from.face} size={46} />
          <View style={{ flex: 1, gap: 1 }}>
            <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{f.mine ? 'You are' : `${f.from.name.split(' ')[0]} is`} free{f.text ? `: ${f.text}` : ''}</T>
            <T as="small" color={Ink.soft} numberOfLines={1}>{soon(f.free!.startsAt)}</T>
          </View>
          {!f.mine && !f.free!.going && <Button label="Me too" busy={busy === f.id} disabled={Boolean(busy)} onPress={() => join(f)} style={{ minHeight: 42, paddingHorizontal: 17 }} />}
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  card: { paddingVertical: 8, borderRadius: 28, backgroundColor: Ink.raised },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingHorizontal: 14 },
});
