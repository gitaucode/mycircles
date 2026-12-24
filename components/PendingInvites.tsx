import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, T } from './ui';
import { Ink } from '../constants/theme';
import { answerInvite, CircleInvite, getInvites } from '../data/api';
import { useToast } from '../providers/ToastProvider';

// Circles that someone wants to add you to. Nothing is shared until you accept.
export default function PendingInvites({ onAccepted }: { onAccepted: () => void }) {
  const [invites, setInvites] = useState<CircleInvite[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();

  useFocusEffect(useCallback(() => {
    getInvites().then(setInvites).catch(() => {});
  }, []));

  async function answer(invite: CircleInvite, accept: boolean) {
    setBusy(invite.circleId);
    try {
      await answerInvite(invite.circleId, accept);
      setInvites((prev) => prev.filter((i) => i.circleId !== invite.circleId));
      if (accept) {
        toast.show(`You joined ${invite.name}.`, 'success');
        onAccepted();
      }
    } catch (err: any) {
      toast.show(err?.message ?? 'Could not answer the invite.', 'error');
    } finally {
      setBusy(null);
    }
  }

  if (invites.length === 0) return null;
  return (
    <View style={styles.wrap}>
      {invites.map((invite) => (
        <View key={invite.circleId} style={styles.card}>
          <View style={{ flex: 1, gap: 12 }}>
            <View>
              <T as="label" style={{ fontSize: 17 }}>{invite.invitedBy} invited you to {invite.name}</T>
              <T as="small" color={Ink.soft}>{invite.memberCount} {invite.memberCount === 1 ? 'person' : 'people'} inside</T>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Join" disabled={busy === invite.circleId} onPress={() => answer(invite, true)} style={{ minHeight: 44 }} />
              <Button label="Decline" kind="glass" disabled={busy === invite.circleId} onPress={() => answer(invite, false)} style={{ minHeight: 44 }} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginBottom: 8, paddingHorizontal: 12 },
  card: { flexDirection: 'row', backgroundColor: Ink.glass, borderWidth: 1, borderColor: Ink.glassEdge, borderRadius: 28, padding: 16 },
});
