import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Button, Face, T } from './ui';
import { Ink } from '../constants/theme';
import { answerAsk, getAsks, JoinAsk } from '../data/api';
import { useToast } from '../providers/ToastProvider';

// People asking to join circles you run or moderate. `circleId` narrows it to one circle.
export default function JoinAsks({ circleId, onAnswered }: { circleId?: string; onAnswered?: () => void }) {
  const toast = useToast();
  const [asks, setAsks] = useState<JoinAsk[]>([]);
  const [busy, setBusy] = useState('');
  useFocusEffect(useCallback(() => { getAsks().then(setAsks).catch(() => {}); }, []));
  const keyOf = (a: JoinAsk) => `${a.circleId}|${a.from.id}`;
  const first = (a: JoinAsk) => a.from.name.split(' ')[0];

  async function answer(ask: JoinAsk, yes: boolean) {
    setBusy(keyOf(ask));
    try {
      await answerAsk(ask, yes);
      setAsks((list) => list.filter((a) => keyOf(a) !== keyOf(ask)));
      if (yes) toast.show(`${first(ask)} is in ${ask.circleName}`, 'success');
      onAnswered?.();
    } catch (e: any) { toast.show(e?.message ?? 'That did not work. Try again.', 'error'); }
    finally { setBusy(''); }
  }
  const shown = circleId ? asks.filter((a) => a.circleId === circleId) : asks;
  if (!shown.length) return null;
  return (
    <View style={{ gap: 12, paddingHorizontal: circleId ? 0 : 14 }}>
      <T as="heading" style={{ paddingLeft: 6 }}>Asking to join</T>
      {shown.map((ask) => (
        <View key={keyOf(ask)} style={s.card}>
          <Pressable accessibilityRole="button" accessibilityLabel={`See ${ask.from.name}'s page`} onPress={() => router.push(`/person/${ask.from.username.replace('@', '')}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Face face={ask.from.face} size={50} />
            <View style={{ flex: 1 }}>
              <T as="label" numberOfLines={1}>{ask.from.name}</T>
              <T as="small" numberOfLines={2}>{ask.from.username}{circleId ? '' : `, for ${ask.circleName}`}</T>
            </View>
          </Pressable>
          {ask.from.bio ? <T as="small" numberOfLines={3}>{ask.from.bio}</T> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label={`Let ${first(ask)} in`} disabled={busy === keyOf(ask)} onPress={() => answer(ask, true)} style={{ minHeight: 44, flex: 1 }} />
            <Button label="No" kind="glass" disabled={busy === keyOf(ask)} onPress={() => answer(ask, false)} style={{ minHeight: 44, minWidth: 84 }} />
          </View>
          <T as="small" color={Ink.muted}>They will see the circle’s earlier messages. If you say no, they are not told.</T>
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({ card: { gap: 12, borderRadius: 26, padding: 16, backgroundColor: Ink.raised } });
