import React, { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Confirm, goBack, IconButton, T } from '../components/ui';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { openPrivacy } from '../lib/links';

type Row = { label: string; icon: keyof typeof Ionicons.glyphMap; go: () => void; danger?: boolean };

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const groups: Row[][] = [
    [
      { label: 'Edit profile', icon: 'person-outline', go: () => router.push('/modal/edit-profile') },
      { label: 'Change photo', icon: 'camera-outline', go: () => router.push('/modal/edit-avatar') },
      ...(Platform.OS === 'web' ? [] : [{ label: 'Notifications', icon: 'notifications-outline' as const, go: () => { Linking.openSettings().catch(() => {}); } }]),
      { label: 'Change password', icon: 'key-outline', go: () => router.push('/modal/change-password') },
      { label: 'Blocked people', icon: 'ban-outline', go: () => router.push('/modal/blocked') },
    ],
    [
      { label: 'Privacy policy', icon: 'document-text-outline', go: openPrivacy },
    ],
    [
      { label: 'Log out', icon: 'log-out-outline', go: () => setLeaving(true) },
      { label: 'Delete account', icon: 'trash-outline', go: () => router.push('/modal/delete-account'), danger: true },
    ],
  ];
  async function confirmLogout() {
    setLeaving(false);
    await logout();
    router.replace('/');
  }
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 30, gap: 22, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10 }}>
          <IconButton icon="chevron-back" label="Back" size={24} onPress={goBack} /><T as="title" accessibilityRole="header">Settings</T>
        </View>
        {groups.map((rows, i) => (
          <View key={i} style={s.group}>
            {rows.map((row, n) => (
              <Pressable key={row.label} accessibilityRole="button" accessibilityLabel={row.label} onPress={row.go} style={({ pressed }) => [s.row, n > 0 && s.line, pressed && { backgroundColor: '#2C2A33' }]}>
                <Ionicons name={row.icon} size={21} color={row.danger ? Ink.danger : Ink.text} />
                <T as="label" color={row.danger ? Ink.danger : Ink.text} style={{ flex: 1 }}>{row.label}</T>
                {!row.danger && row.label !== 'Log out' && <Ionicons name="chevron-forward" size={17} color={Ink.muted} />}
              </Pressable>
            ))}
          </View>
        ))}
        <T as="small" color={Ink.muted} style={{ textAlign: 'center' }}>Logged in as {user?.username}</T>
      </ScrollView>
      <Confirm open={leaving} title="Log out?" text="Your circles and messages stay safe. You will stop getting notifications on this phone."
        action="Log out" onYes={confirmLogout} onNo={() => setLeaving(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  group: { marginHorizontal: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: '#1B1920' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingHorizontal: 18 },
  line: { borderTopWidth: 1, borderTopColor: '#2A2831' },
});
