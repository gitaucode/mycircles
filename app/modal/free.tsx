import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import CirclePicks, { startPicks } from '../../components/CirclePicks';
import { Button, Field, glass, IconButton, Sheet, T } from '../../components/ui';
import { momentTimes } from '../../components/WhenPicker';
import { Ink } from '../../constants/theme';
import { addStory } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

const at = (days: number, hour: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d; };
// Only the times that still make sense right now.
function choices() {
  const now = new Date(), hour = now.getHours(), day = now.getDay();
  const list = [{ label: 'Right now', start: now }];
  if (hour < 18) list.push({ label: 'Tonight', start: at(0, 19) });
  list.push({ label: 'Tomorrow', start: at(1, 14) });
  if (day >= 1 && day <= 4) list.push({ label: 'Saturday', start: at(6 - day, 14) });
  if (day >= 1 && day <= 5) list.push({ label: 'Sunday', start: at(7 - day, 14) });
  return list;
}

export default function ImFree() {
  const { circle } = useLocalSearchParams<{ circle?: string }>();
  const { circles } = useCircles();
  const toast = useToast();
  const [options] = useState(choices);
  const [when, setWhen] = useState(options[0].label);
  const [text, setText] = useState('');
  const [needed, setNeeded] = useState(3);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const to = picked ?? startPicks(circle, circles);

  async function share() {
    const choice = options.find((o) => o.label === when)!;
    const start = choice.label === 'Right now' ? new Date() : choice.start;
    setBusy(true);
    try {
      await addStory({ kind: 'free', circleIds: to, text, needed, date: start.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), time: start.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), ...momentTimes(start) });
      router.replace('/(tabs)/circles');
      toast.show('Your people can see you are free', 'success');
    } catch (e: any) { toast.show(e?.message ?? 'Not shared. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return (
    <Sheet title="I'm free" footer={<Button label="Tell them" busy={busy} disabled={!to.length} onPress={share} />}>
      <View style={{ gap: 10 }}>
        <T as="label">When?</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {options.map((o) => (
            <Pressable key={o.label} accessibilityRole="radio" accessibilityState={{ checked: when === o.label }} accessibilityLabel={o.label} onPress={() => setWhen(o.label)}
              style={{ minHeight: 46, paddingHorizontal: 18, borderRadius: 23, justifyContent: 'center', backgroundColor: when === o.label ? Ink.text : Ink.glass }}>
              <T as="label" color={when === o.label ? Ink.white : Ink.text}>{o.label}</T>
            </Pressable>
          ))}
        </View>
      </View>
      <Field label="For what?" hint="Leave it empty if you're up for anything." value={text} onChangeText={setText} placeholder="Nyama choma, FIFA, a walk" maxLength={60} />
      <View style={[glass, { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 24, padding: 14 }]}>
        <View style={{ flex: 1 }}>
          <T as="label">It's a plan at {needed} people</T>
          <T as="small" color={Ink.soft}>Counting you. Friends tap Me too until you get there.</T>
        </View>
        <IconButton icon="remove" label="Fewer people" back={Ink.glass} disabled={needed <= 2} onPress={() => setNeeded(needed - 1)} />
        <IconButton icon="add" label="More people" back={Ink.glass} disabled={needed >= 20} onPress={() => setNeeded(needed + 1)} />
      </View>
      <CirclePicks picked={to} onChange={setPicked} />
    </Sheet>
  );
}
