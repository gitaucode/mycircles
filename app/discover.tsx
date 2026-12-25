import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import FoundCircle from '../components/FoundCircle';
import { Button, Face, goBack, IconButton, T } from '../components/ui';
import { Font, Ink } from '../constants/theme';
import { discover } from '../data/api';

type Found = Awaited<ReturnType<typeof discover>>;

// Finding people, and circles whose owners let them be found.
export default function DiscoverScreen() {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  useFocusEffect(useCallback(() => { setRound((n) => n + 1); }, [])); // someone may have let you in meanwhile
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      discover(query.trim()).then((f) => { if (live) { setFound(f); setFailed(false); } }).catch(() => { if (live) setFailed(true); });
    }, query ? 300 : 0);
    return () => { live = false; clearTimeout(timer); };
  }, [query, round]);
  const looking = Boolean(query.trim()), none = found && !found.circles.length && !found.people.length;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top']}>
      <View style={s.head}>
        <IconButton icon="chevron-back" label="Back" onPress={goBack} />
        <View style={s.box}>
          <Ionicons name="search" size={19} color={Ink.muted} />
          <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel="Find people and circles" value={query} onChangeText={setQuery} placeholder="Find people and circles" placeholderTextColor={Ink.muted} autoCapitalize="none" autoCorrect={false} returnKeyType="search" style={s.input} />
          {query ? <IconButton icon="close" label="Clear" size={19} color={Ink.muted} onPress={() => setQuery('')} /> : null}
        </View>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
        {!found && (failed ? <View style={s.none}><T as="heading">Could not search</T><Button label="Try again" kind="quiet" onPress={() => setRound((n) => n + 1)} /></View> : <ActivityIndicator color={Ink.text} style={{ marginTop: 50 }} />)}
        {found && found.circles.length > 0 && (
          <View style={{ gap: 18 }}>
            <T as="heading">{looking ? 'Circles' : 'Circles you can ask to join'}</T>
            {found.circles.map((circle) => <FoundCircle key={circle.id} circle={circle} />)}
          </View>
        )}
        {found && found.people.length > 0 && (
          <View style={{ gap: 6 }}>
            <T as="heading" style={{ marginBottom: 6 }}>{looking ? 'People' : 'Posting for everyone'}</T>
            {found.people.map((p) => (
              <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`See ${p.name}'s page`} onPress={() => router.push(`/person/${p.username.replace('@', '')}`)} style={({ pressed }) => [s.person, pressed && { opacity: 0.7 }]}>
                <Face face={p.face} size={50} />
                <View style={{ flex: 1 }}><T as="label" numberOfLines={1} style={{ fontFamily: Font.strong }}>{p.name}</T><T as="small" color={Ink.muted}>{p.username}</T></View>
                <Ionicons name="chevron-forward" size={18} color={Ink.muted} />
              </Pressable>
            ))}
          </View>
        )}
        {none && (
          <View style={s.none}>
            <T as="heading" style={{ textAlign: 'center' }}>{looking ? `Nothing for “${query.trim()}”` : 'Nothing to find yet'}</T>
            <T color={Ink.soft} style={{ textAlign: 'center' }}>{looking ? 'Check the spelling, or ask them for their username. Private circles never show up here.' : 'Circles show up here when their owner turns on “Let people find this circle”.'}</T>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 64, paddingLeft: 6, paddingRight: 16, width: '100%', maxWidth: 560, alignSelf: 'center' },
  box: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, height: 48, borderRadius: 24, paddingLeft: 16, paddingRight: 4, backgroundColor: '#211F27' },
  input: { flex: 1, height: 48, fontFamily: Font.regular, fontSize: 16, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null) },
  page: { gap: 34, padding: 16, paddingBottom: 60, width: '100%', maxWidth: 560, alignSelf: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 62 },
  none: { alignItems: 'center', gap: 10, padding: 30, paddingTop: 50 },
});
