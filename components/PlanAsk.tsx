import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, glass, T } from './ui';
import { Ink } from '../constants/theme';
import { OpenPlan, rsvpPlan } from '../data/api';
import { useToast } from '../providers/ToastProvider';

export default function PlanAsk({ plan, onChange }: { plan: OpenPlan; onChange: () => Promise<unknown> }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  async function answer(status: 'in' | 'out') {
    setBusy(status);
    try {
      await rsvpPlan(plan.id, status);
      if (status === 'in') router.push({ pathname: '/circle/[id]/detail', params: { id: plan.circleId, song: plan.id } });
      await onChange();
    } catch (e: any) { toast.show(e?.message ?? 'Answer not saved. Try again.', 'error'); }
    finally { setBusy(''); }
  }
  return (
    <View style={[s.ask, glass]}>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/circle/${plan.circleId}/detail`)} style={{ gap: 2 }}>
        <T as="heading">{plan.title}</T>
        <T color={Ink.soft}>{plan.when}{plan.location ? `, ${plan.location}` : ''}</T>
        <T as="small" color={Ink.soft}>{plan.circleName}, {plan.going} in so far</T>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label="Can't" kind="glass" busy={busy === 'out'} disabled={Boolean(busy)} onPress={() => answer('out')} style={{ flex: 1 }} />
        <Button label="I'm in" busy={busy === 'in'} disabled={Boolean(busy)} onPress={() => answer('in')} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({ ask: { borderRadius: 30, padding: 18, gap: 14 } });
