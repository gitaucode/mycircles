import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Cluster, Sheet, T } from '../../components/ui';
import { Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { joinByInvite } from '../../data/api';

export default function InviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { isAuthenticated, isLoading } = useAuth();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const started = useRef(-1);
  const redirectTo = `/invite/${token}`;

  useEffect(() => {
    if (isLoading || !isAuthenticated || !token || started.current === attempt) return;
    started.current = attempt;
    setError('');
    joinByInvite(token)
      .then(({ circleId }) => { router.replace('/(tabs)/circles'); router.push(`/circle/${circleId}/chat`); })
      .catch((e) => setError(e?.message ?? 'Could not join. Try again.'));
  }, [attempt, isAuthenticated, isLoading, token]);

  if (isLoading || (isAuthenticated && !error)) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.white }}><ActivityIndicator color={Ink.text} /></View>;
  }
  return (
    <Sheet onClose={() => router.replace('/')} footer={isAuthenticated
      ? <Button label="Try again" onPress={() => setAttempt((n) => n + 1)} />
      : <View style={{ gap: 8 }}>
          <Button label="Create an account" onPress={() => router.push({ pathname: '/register', params: { redirectTo } })} />
          <Button label="Log in" kind="quiet" onPress={() => router.push({ pathname: '/login', params: { redirectTo } })} />
        </View>}>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 30 }}>
        <Cluster size={140} faces={[3, 2, 5].map((n) => ({ avatarId: `avatar_${n}` }))} />
        <T as="title" style={{ textAlign: 'center' }}>{error ? 'This invite did not work' : 'Someone saved you a seat'}</T>
        <T color={Ink.soft} style={{ textAlign: 'center' }}>{error || 'Log in or create an account, and you will go straight into their circle.'}</T>
      </View>
    </Sheet>
  );
}
