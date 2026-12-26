import React, { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import Stars, { GOLD } from '../../components/Stars';
import { Button, Face, Sheet, T } from '../../components/ui';
import { signName } from '../../constants/sky';
import { Font, Ink } from '../../constants/theme';
import { ApiError, CircleStars, getStars, shareStars } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

// Today's card for one circle, with everyone's own line.
export default function StarsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { circles } = useCircles();
  const toast = useToast();
  const [today, setToday] = useState<CircleStars | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { setFailed(false); getStars(id).then(setToday).catch(() => setFailed(true)); }, [id]);
  useFocusEffect(load);
  const chat = () => router.replace(`/circle/${id}/chat`);
  async function share() {
    setBusy(true);
    try { await shareStars(id); chat(); }
    catch (e: any) {
      if (e instanceof ApiError && e.status === 409) load();
      toast.show(e?.message ?? 'Not shared. Try again.', 'error'); setBusy(false);
    }
  }
  const card = today?.card, name = circles.find((c) => c.id === id)?.name;
  return (
    <Sheet solid title="Today’s stars" footer={card ? (today!.shared ? <Button label="It’s in the chat already" kind="quiet" onPress={chat} /> : <Button label="Share to the chat" icon="paper-plane-outline" busy={busy} onPress={share} />) : undefined}>
      {card ? (
        <>
          <View style={{ alignItems: 'center', gap: 12, paddingBottom: 10 }}>
            <Stars sign={card.sign} width={156} />
            <T as="small" color={Ink.muted}>{[name, today!.day].filter(Boolean).join(', ')}</T>
            <T as="title" style={{ textAlign: 'center', fontSize: 27, lineHeight: 33, letterSpacing: -0.6 }}>{card.line}</T>
          </View>
          {card.people.map((p) => (
            <View key={p.id} style={{ flexDirection: 'row', gap: 13, paddingVertical: 4 }}>
              <Face face={p.face} size={46} />
              <View style={{ flex: 1, gap: 2 }}>
                <T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{p.name}<T color={GOLD} style={{ fontSize: 15 }}>  {signName(p.sign)}</T></T>
                <T color={Ink.soft}>{p.line}</T>
              </View>
            </View>
          ))}
        </>
      ) : failed ? <Button label="Could not load. Try again" kind="quiet" onPress={load} />
        : !today ? <ActivityIndicator color={Ink.text} style={{ marginTop: 40 }} />
          : <T color={Ink.soft} style={{ textAlign: 'center', paddingVertical: 30 }}>{today.off ? 'This circle has the daily card switched off.' : 'The card shows up when you and someone else here have picked a star sign.'}</T>}
    </Sheet>
  );
}
