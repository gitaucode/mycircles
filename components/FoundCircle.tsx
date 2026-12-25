import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Cover, T } from './ui';
import { Font, Ink } from '../constants/theme';
import { askToJoin, cancelAsk, FoundCircle as Found } from '../data/api';
import { useCircles } from '../hooks/useCircles';
import { useToast } from '../providers/ToastProvider';

// A circle that let itself be found. Its owner says who gets in.
export default function FoundCircle({ circle }: { circle: Found }) {
  const toast = useToast();
  const { refresh } = useCircles();
  const [state, setState] = useState(circle.state);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setState(circle.state); }, [circle.state]);
  const enter = () => router.push(`/circle/${circle.id}/chat`);
  async function press() {
    if (state === 'in') return enter();
    setBusy(true);
    try {
      if (state === 'asked') { await cancelAsk(circle.id); setState('out'); }
      else {
        const next = (await askToJoin(circle.id)).state;
        setState(next);
        if (next === 'in') { refresh(); enter(); } else toast.show(`Asked. You will know when ${circle.name} lets you in.`, 'success');
      }
    } catch (e: any) { toast.show(e?.message ?? 'That did not work. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <View style={s.row}>
      <Pressable disabled={state !== 'in'} accessibilityRole="button" accessibilityLabel={`Open ${circle.name}`} onPress={enter} style={s.cover}><Cover circle={circle} /></Pressable>
      <View style={{ flex: 1, gap: 1 }}>
        <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{circle.name}</T>
        {circle.about ? <T as="small" numberOfLines={2}>{circle.about}</T> : null}
        <T as="small" color={Ink.muted}>{circle.people} {circle.people === 1 ? 'person' : 'people'}</T>
      </View>
      <Button label={state === 'in' ? 'Open' : state === 'asked' ? 'Asked' : 'Ask to join'} kind={state === 'out' ? 'solid' : 'quiet'} busy={busy} onPress={press} style={{ minHeight: 44, paddingHorizontal: 16 }} />
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  cover: { width: 60, height: 60, borderRadius: 30, overflow: 'hidden' },
});
