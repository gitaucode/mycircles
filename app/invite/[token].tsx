import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Backdrop, Button, Cover, Sheet, T } from '../../components/ui';
import Ring from '../../components/Ring';
import { Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError, InvitePreview, joinByInvite, previewInvite } from '../../data/api';

const problem = (e: unknown) => (e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection and try again.');

// Shows whose circle it is before asking for anything. `join` means they already said yes, then signed up or logged in.
export default function InviteScreen() {
  const { token, join } = useLocalSearchParams<{ token: string; join?: string }>();
  const { isAuthenticated, isLoading } = useAuth();
  const [circle, setCircle] = useState<InvitePreview | null>(null);
  const [error, setError] = useState('');
  const [dead, setDead] = useState(false); // trying again will not help
  const [busy, setBusy] = useState(false);
  const joined = useRef(false);

  const enter = (id: string) => { router.replace('/(tabs)/home'); router.push(`/circle/${id}/chat`); };
  const look = useCallback(async () => {
    setError('');
    try { setCircle(await previewInvite(token)); }
    catch (e) { setError(problem(e)); setDead(e instanceof ApiError && e.status === 404); }
  }, [token]);
  useEffect(() => { if (!isLoading && token) look(); }, [isLoading, look, token]);

  const accept = useCallback(async () => {
    setBusy(true); setError('');
    try { enter((await joinByInvite(token)).circleId); }
    catch (e) { setError(problem(e)); setBusy(false); }
  }, [token]);
  useEffect(() => {
    if (!circle || !isAuthenticated || joined.current) return;
    if (circle.circleId) { joined.current = true; enter(circle.circleId); }
    else if (join) { joined.current = true; accept(); }
  }, [accept, circle, isAuthenticated, join]);

  if (!circle && !error) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.white }}><ActivityIndicator color={Ink.text} /></View>;
  }
  if (!circle) {
    return (
      <Sheet solid onClose={() => router.replace('/')} footer={dead
        ? <Button label="Open My Circles" onPress={() => router.replace('/')} /> : <Button label="Try again" onPress={look} />}>
        <View style={{ gap: 10, flex: 1, justifyContent: 'center' }}>
          <T as="title" style={{ textAlign: 'center' }}>{dead ? 'This invite doesn’t work any more' : 'Could not open the invite'}</T>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>{error}</T>
        </View>
      </Sheet>
    );
  }
  const redirectTo = `/invite/${token}?join=1`;
  const covered = { coverUri: circle.coverUri, gradientIndex: circle.gradientIndex };
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <Backdrop circle={covered} dim={0.45} />
      <Sheet clear onClose={() => router.replace('/')} footer={isAuthenticated
        ? <Button label={`Join ${circle.name}`} busy={busy} onPress={accept} />
        : <View style={{ gap: 8 }}>
            <Button label="Create an account to join" onPress={() => router.push({ pathname: '/register', params: { redirectTo } })} />
            <Button label="I have an account" kind="glass" onPress={() => router.push({ pathname: '/login', params: { redirectTo } })} />
          </View>}>
        <View style={{ alignItems: 'center', justifyContent: 'center', gap: 26, flex: 1 }}>
          <Ring at={1} size={250}>
            <View style={{ width: 214, height: 214, borderRadius: 107, overflow: 'hidden' }}><Cover circle={covered} /></View>
          </Ring>
          <View style={{ gap: 8 }}>
            <T color={Ink.soft} style={{ textAlign: 'center' }}>You’re invited to</T>
            <T as="title" style={{ textAlign: 'center', fontSize: 38, lineHeight: 42, letterSpacing: -1.4 }}>{circle.name}</T>
            <T color={Ink.soft} style={{ textAlign: 'center' }}>{circle.host}’s private circle. {circle.people === 1 ? '1 person is' : `${circle.people} people are`} inside.</T>
          </View>
          {error ? <T color={Ink.danger} style={{ textAlign: 'center' }}>{error}</T> : null}
        </View>
      </Sheet>
    </View>
  );
}
