import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Backdrop, Button, Cover, Confirm, Face, glass, T } from '../../components/ui';
import Pull from '../../components/Pull';
import { Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { getMyMoments, PastMoment } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';

export default function YouScreen() {
  const { user, logout } = useAuth();
  const { circles, refresh } = useCircles();
  const [leaving, setLeaving] = useState(false);
  const [moments, setMoments] = useState<PastMoment[]>([]);
  const load = useCallback(() => getMyMoments().then((m) => { setMoments(m); return true; }).catch(() => false), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function confirmLogout() {
    setLeaving(false);
    await logout();
    router.replace('/');
  }

  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
    <Backdrop circle={{ faces: user ? [user as any] : [], gradientIndex: user?.gradientIndex }} dim={0.38} />
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <Pull onRefresh={async () => { refresh(); return load(); }}>
      <ScrollView contentContainerStyle={s.page}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change your photo" onPress={() => router.push('/modal/edit-avatar')}>
          <Face face={user} size={120} />
          <View style={s.pencil}><Ionicons name="camera-outline" size={18} color={Ink.white} /></View>
        </Pressable>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <T as="title" style={{ textAlign: 'center' }}>{user?.name}</T>
          <T color={Ink.soft}>{user?.username}</T>
          {user?.bio?.trim() ? <T style={{ textAlign: 'center', marginTop: 8 }}>{user.bio}</T> : null}
        </View>
        <Button label="Edit profile" kind="quiet" onPress={() => router.push('/modal/edit-profile')} />

        {moments.length > 0 && (
          <View style={s.section}>
            <T as="heading">Your Moments</T>
            <View style={s.orbits}>
              {moments.map((m) => (
                <Pressable key={m.id} accessibilityRole="button" accessibilityLabel={`Watch ${m.title}`} onPress={() => router.push(`/moment/${m.id}`)} style={s.orbit}>
                  <View style={{ width: 98, height: 128, borderRadius: 26, overflow: 'hidden' }}><Cover circle={{ coverUri: m.coverUri }} /></View>
                  <T as="small" numberOfLines={2} color={Ink.text} style={{ textAlign: 'center' }}>{m.title}</T>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {circles.length > 0 && (
          <View style={s.section}>
            <T as="heading">You're in {circles.length} {circles.length === 1 ? 'circle' : 'circles'}</T>
            <View style={s.orbits}>
              {circles.map((circle) => (
                <Pressable key={circle.id} accessibilityRole="button" onPress={() => router.push(`/circle/${circle.id}/detail`)} style={s.orbit}>
                  <View style={{ width: 98, height: 118, borderRadius: 26, overflow: 'hidden' }}><Cover circle={circle} /></View>
                  <T as="small" numberOfLines={1} color={Ink.text}>{circle.name}</T>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        <View style={[s.menu, glass]}>
          {([['Blocked people', () => router.push('/modal/blocked')], ['Log out', () => setLeaving(true)], ['Delete account', () => router.push('/modal/delete-account')]] as const).map(([label, go]) => (
            <Pressable key={label} accessibilityRole="button" onPress={go} style={({ pressed }) => [s.item, pressed && { backgroundColor: Ink.glass }]}>
              <T as="label" color={label === 'Delete account' ? Ink.danger : Ink.text}>{label}</T>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      </Pull>
      <Confirm open={leaving} title="Log out?" text="Your circles and messages stay safe. You will stop getting notifications on this phone."
        action="Log out" onYes={confirmLogout} onNo={() => setLeaving(false)} />
    </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  page: { alignItems: 'center', padding: 24, paddingBottom: 120, gap: 20, width: '100%', maxWidth: 560, alignSelf: 'center' },
  pencil: { position: 'absolute', right: 2, bottom: 2, width: 40, height: 40, borderRadius: 20, backgroundColor: Ink.text, borderWidth: 3, borderColor: Ink.white, alignItems: 'center', justifyContent: 'center' },
  section: { alignSelf: 'stretch', gap: 16, marginTop: 12 },
  orbits: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  orbit: { width: 98, alignItems: 'center', gap: 6 },
  menu: { alignSelf: 'stretch', borderRadius: 26, paddingVertical: 6, overflow: 'hidden', marginTop: 8 },
  item: { minHeight: 50, justifyContent: 'center', paddingHorizontal: 20 },
});
