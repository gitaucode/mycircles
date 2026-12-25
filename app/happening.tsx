import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import JoinAsks from '../components/JoinAsks';
import Pull from '../components/Pull';
import PendingInvites from '../components/PendingInvites';
import { Button, goBack, IconButton, T } from '../components/ui';
import { Ink } from '../constants/theme';
import { getAsks, getInvites } from '../data/api';
import { useCircles } from '../hooks/useCircles';

// Circles that want you, and people who want into yours.
export default function InvitesScreen() {
  const insets = useSafeAreaInsets();
  const { refresh } = useCircles();
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0); // a new number makes both lists load again
  const load = useCallback(async () => {
    try { const [a, b] = await Promise.all([getInvites(), getAsks()]); setCount(a.length + b.length); setFailed(false); return true; } catch { setFailed(true); return false; }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const answered = () => { refresh(); load(); };
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Pull under onRefresh={async () => { setTick((n) => n + 1); return load(); }}>
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40, gap: 22, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          <View style={s.head}><IconButton icon="chevron-back" label="Back" back={Ink.glass} size={22} onPress={goBack} /><T as="title" accessibilityRole="header">Invites</T></View>
          <PendingInvites key={`i${tick}`} onAccepted={answered} />
          <JoinAsks key={`a${tick}`} onAnswered={answered} />
          {count === null && (failed ? <View style={{ padding: 20 }}><Button label="Could not load. Try again" kind="glass" onPress={load} /></View> : <ActivityIndicator color={Ink.text} />)}
          {count === 0 && (
            <View style={{ alignItems: 'center', gap: 6, padding: 30 }}>
              <T as="heading">Nothing waiting</T>
              <T color={Ink.soft} style={{ textAlign: 'center' }}>Circles that invite you, and people asking to join yours, show up here.</T>
            </View>
          )}
        </ScrollView>
      </Pull>
    </View>
  );
}

const s = StyleSheet.create({ head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 } });
