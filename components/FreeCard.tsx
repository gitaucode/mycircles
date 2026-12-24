import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Face, glass, T } from './ui';
import { Ink } from '../constants/theme';
import { joinFree, StoryItem } from '../data/api';
import { soon } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

const first = (name: string) => name.split(' ')[0];

// What is happening, and the one button that matters. Shared by Home and the story screen.
export function MeToo({ story, onChange, big }: { story: StoryItem; onChange: () => Promise<unknown> | void; big?: boolean }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const free = story.free!;
  const short = free.needed - free.joined.length;
  async function tap(going: boolean) {
    setBusy(true);
    try {
      const { planId } = await joinFree(story.id, story.circleId, going);
      if (going && planId && !free.planId) toast.show("It's on! You have a plan.", 'success');
      await onChange();
    } catch (e: any) { toast.show(e?.message ?? 'That did not work. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <View style={{ gap: 14, alignSelf: 'stretch' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: big ? 'center' : 'flex-start' }}>
        {free.joined.slice(0, 6).map((p, i) => <View key={p.id} style={{ marginLeft: i ? -9 : 0 }}><Face face={p.face} size={big ? 44 : 34} edge={Ink.white} /></View>)}
        <T as="small" color={Ink.soft} style={{ marginLeft: 9 }}>
          {free.planId && short <= 0 ? `${free.joined.length} in, it's on` : `${short} more and it's a plan`}
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {!story.mine && <Button label={free.going ? "I'm out" : 'Me too'} kind={free.going ? 'glass' : 'solid'} busy={busy} onPress={() => tap(!free.going)} style={{ flex: 1 }} />}
        {free.planId ? <Button label="See the plan" kind={free.going || story.mine ? 'solid' : 'glass'} onPress={() => router.push(`/circle/${story.circleId}/detail`)} style={{ flex: 1 }} /> : null}
      </View>
    </View>
  );
}

export default function FreeCard({ story, onChange }: { story: StoryItem; onChange: () => Promise<unknown> | void }) {
  return (
    <View style={[s.card, glass]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${story.circleName} chat`} onPress={() => router.push(`/circle/${story.circleId}/chat`)} style={{ gap: 3 }}>
        <T as="title" style={{ fontSize: 26, lineHeight: 30 }}>{story.mine ? "You're" : `${first(story.from.name)} is`} free{story.text ? `: ${story.text}` : ''}</T>
        <T color={Ink.soft}>{soon(story.free!.startsAt)}, {story.circleName}</T>
      </Pressable>
      <MeToo story={story} onChange={onChange} />
    </View>
  );
}

const s = StyleSheet.create({ card: { borderRadius: 30, padding: 18, gap: 16 } });
