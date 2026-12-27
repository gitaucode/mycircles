import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Face, IconButton, T } from '../../components/ui';
import Pull from '../../components/Pull';
import { Font, Ink } from '../../constants/theme';
import { DirectChat } from '../../data/api';
import { useDirects } from '../../hooks/useDirects';
import { listTime, plainLinks } from '../../lib/ago';

function Row({ chat }: { chat: DirectChat }) {
  const fresh = chat.unread > 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${chat.person.name}${fresh ? `, ${chat.unread} new` : ''}`} onPress={() => router.push(`/circle/${chat.id}/chat`)} style={({ pressed }) => [s.row, pressed && { backgroundColor: Ink.raised }]}>
      <Face face={chat.person.face} size={56} />
      <View style={{ flex: 1, gap: 2 }}>
        <T as="label" numberOfLines={1} style={{ fontSize: 17, fontFamily: fresh ? Font.strong : Font.medium }}>{chat.person.name}</T>
        <T numberOfLines={1} color={fresh ? Ink.text : Ink.muted} style={{ fontSize: 15, lineHeight: 20 }}>{plainLinks(chat.last)}</T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <T as="small" color={fresh ? Ink.hot : Ink.muted} style={{ fontSize: 13 }}>{listTime(chat.at)}</T>
        {fresh ? <View style={s.count}><T color={Ink.on} style={{ fontSize: 13, lineHeight: 17, fontFamily: Font.strong }}>{chat.unread > 99 ? '99+' : chat.unread}</T></View> : <View style={{ height: 24 }} />}
      </View>
    </Pressable>
  );
}

// Private chats, one person each. A circle's own chat is inside the circle.
export default function ChatsScreen() {
  const { directs, failed, refresh } = useDirects();
  const [query, setQuery] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, [refresh]));
  const chats = directs?.chats ?? [], asks = directs?.asks ?? [], find = (query ?? '').trim().toLowerCase();
  const shown = chats.filter((c) => c.person.name.toLowerCase().includes(find) || c.person.username?.includes(find));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top']}>
      <View style={s.head}>
        {query === null ? <T as="title" accessibilityRole="header" style={{ flex: 1 }}>Chats</T> : (
          <TextInput cursorColor={Ink.accent} selectionColor="#FF5A3C66" accessibilityLabel="Search chats" autoFocus value={query} onChangeText={setQuery} placeholder="Search by name" placeholderTextColor={Ink.muted} style={s.search} />
        )}
        {(chats.length > 5 || query !== null) && <IconButton icon={query === null ? 'search' : 'close'} label={query === null ? 'Search' : 'Close search'} size={22} onPress={() => setQuery(query === null ? '' : null)} />}
        {query === null && <IconButton icon="create-outline" label="New chat" size={22} color={Ink.white} back={Ink.text} onPress={() => router.push('/modal/new-chat')} />}
      </View>
      <Pull onRefresh={refresh}>
        <FlatList data={shown} keyExtractor={(c) => c.id} renderItem={({ item }) => <Row chat={item} />} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} tintColor={Ink.text} />}
          ListHeaderComponent={query === null && asks.length > 0 ? (
            <View style={s.asks}>
              <T as="heading" style={{ paddingHorizontal: 18, paddingTop: 14 }}>Wants to message you</T>
              {asks.map((chat) => <Row key={chat.id} chat={chat} />)}
            </View>
          ) : null}
          ListEmptyComponent={!directs ? (failed ? <View style={s.empty}><T as="heading">Could not load your chats</T><Button label="Try again" onPress={refresh} /></View> : <ActivityIndicator color={Ink.text} style={{ marginTop: 60 }} />)
            : find ? <T color={Ink.soft} style={{ textAlign: 'center', padding: 30 }}>No chat with "{query}"</T> : (
              <View style={s.empty}>
                <Ionicons name="lock-closed" size={26} color={Ink.muted} />
                <T as="heading" style={{ textAlign: 'center' }}>Just the two of you</T>
                <T color={Ink.soft} style={{ textAlign: 'center', marginBottom: 8 }}>Private messages with one person live here. Your circles’ chats are inside each circle.</T>
                <Button label="Start a chat" onPress={() => router.push('/modal/new-chat')} />
              </View>
            )} />
      </Pull>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 62, paddingLeft: 18, paddingRight: 14, width: '100%', maxWidth: 600, alignSelf: 'center' },
  search: { flex: 1, height: 46, borderRadius: 23, paddingHorizontal: 18, backgroundColor: Ink.field, fontFamily: Font.regular, fontSize: 16, color: Ink.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as any : null) },
  page: { paddingBottom: 120, width: '100%', maxWidth: 600, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 78, paddingHorizontal: 18, paddingVertical: 10 },
  count: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: Ink.accent },
  asks: { marginHorizontal: 12, marginBottom: 10, paddingBottom: 6, borderRadius: 28, backgroundColor: Ink.raised, overflow: 'hidden' },
  empty: { alignItems: 'center', gap: 8, paddingHorizontal: 36, paddingTop: 80 },
});
