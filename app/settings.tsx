import React, { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Confirm, goBack, IconButton, T } from '../components/ui';
import Toggle from '../components/Toggle';
import { useToast } from '../providers/ToastProvider';
import { Ink } from '../constants/theme';
import { useAuth } from '../contexts/AuthContext';
import { changeLook, look } from '../lib/look';
import { openPrivacy, openRules } from '../lib/links';

const LOOKS = [['phone', 'Same as phone', 'phone-portrait-outline'], ['light', 'Light', 'sunny-outline'], ['dark', 'Dark', 'moon-outline']] as const;

type Row = { label: string; icon: keyof typeof Ionicons.glyphMap; go: () => void; danger?: boolean };

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout, updateUser } = useAuth();
  const toast = useToast();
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
      ...(user?.admin ? [{ label: 'Reports', icon: 'flag-outline' as const, go: () => router.push('/reports') }] : []),
      { label: 'Community rules', icon: 'heart-outline', go: openRules },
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
        <View style={[s.group, { paddingHorizontal: 18, paddingVertical: 12, gap: 14 }]}>
          <Toggle label="Let people find me" note={`Off means only someone who types ${user?.username} exactly will find you.`} on={user?.findable !== false} onChange={(findable) => { updateUser({ findable }).catch(() => toast.show('Not saved. Try again.', 'error')); }} />
          <Toggle label="Links to my posts work outside Choomi" note="Only posts you made for everyone. Off means people need an account to open them." on={user?.outside !== false} onChange={(outside) => { updateUser({ outside }).catch(() => toast.show('Not saved. Try again.', 'error')); }} />
        </View>
        <View style={[s.group, { paddingHorizontal: 18, paddingVertical: 15, gap: 12 }]}>
          <T as="label" accessibilityRole="header">Look</T>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
            {LOOKS.map(([id, name, icon]) => (
              <Pressable key={id} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: look === id }} aria-checked={look === id}
                onPress={() => { if (look !== id) changeLook(id).catch(() => toast.show('Close the app and open it again to see it.', 'info')); }} style={[s.look, look === id && { backgroundColor: Ink.text }]}>
                <Ionicons name={icon} size={20} color={look === id ? Ink.white : Ink.text} />
                <T as="label" color={look === id ? Ink.white : Ink.text} style={{ fontSize: 14, lineHeight: 18 }}>{name}</T>
              </Pressable>
            ))}
          </View>
        </View>
        {groups.map((rows, i) => (
          <View key={i} style={s.group}>
            {rows.map((row, n) => (
              <Pressable key={row.label} accessibilityRole="button" accessibilityLabel={row.label} onPress={row.go} style={({ pressed }) => [s.row, n > 0 && s.line, pressed && { backgroundColor: Ink.pressed }]}>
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
  look: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 64, paddingHorizontal: 8, borderRadius: 18, backgroundColor: Ink.field },
  group: { marginHorizontal: 16, borderRadius: 22, overflow: 'hidden', backgroundColor: Ink.raised },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingHorizontal: 18 },
  line: { borderTopWidth: 1, borderTopColor: Ink.line },
});
