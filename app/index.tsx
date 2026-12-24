import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Backdrop, Button, Cover, T } from '../components/ui';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';

const face = (n: number) => ({ faces: [{ initials: '', gradientIndex: n, avatarId: `avatar_${n}` }] });
const CARDS = [{ n: 2, name: 'Sunday Football', turn: '-7deg', x: -0.72 }, { n: 5, name: 'Study Squad', turn: '7deg', x: 0.72 }, { n: 3, name: 'Campus Crew', turn: '0deg', x: 0 }];

export default function WelcomeScreen() {
  const { isAuthenticated, isLoading } = useAuth();
  const { width, height } = useWindowDimensions();
  // Only while this screen is showing. Behind the sign-up form it must not pull new people away.
  useFocusEffect(React.useCallback(() => {
    if (!isLoading && isAuthenticated) router.replace('/(tabs)/circles');
  }, [isAuthenticated, isLoading]));

  const cardHeight = Math.max(170, Math.min(340, height - 430));
  const cardWidth = cardHeight * 0.72;
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white, overflow: 'hidden' }}>
      <Backdrop circle={face(5)} dim={0.3} />
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {CARDS.map(({ n, name, turn, x }) => (
            <View key={n} style={[s.card, { width: cardWidth, height: cardHeight, left: width / 2 - cardWidth / 2 + x * cardWidth * 1.35, transform: [{ rotate: turn }] }]}>
              <Cover circle={face(n)} />
              <LinearGradient colors={['rgba(10,8,14,0)', 'rgba(10,8,14,0.85)']} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
              <T as="heading" style={{ textAlign: 'center', padding: 16 }}>{name}</T>
            </View>
          ))}
        </View>
        <View style={s.words}>
          <T as="title" style={{ fontSize: 38, lineHeight: 41, letterSpacing: -1.4, textAlign: 'center' }}>All your people, one circle at a time</T>
          <T color={Ink.soft} style={{ textAlign: 'center' }}>Private group chats. Only people you invite can join.</T>
          <View style={{ gap: 8, marginTop: 16 }}>
            <Button label="Create an account" onPress={() => router.push('/register')} disabled={isLoading} />
            <Button label="Log in" kind="glass" onPress={() => router.push('/login')} disabled={isLoading} />
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  card: { position: 'absolute', justifyContent: 'flex-end', borderRadius: 30, overflow: 'hidden', borderWidth: 1, borderColor: Ink.glassEdge },
  words: { padding: 24, gap: 10, width: '100%', maxWidth: 520, alignSelf: 'center' },
});
