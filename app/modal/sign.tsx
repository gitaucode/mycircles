import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Stars from '../../components/Stars';
import { Button, goBack, Sheet, T } from '../../components/ui';
import { Sign, SIGNS } from '../../constants/sky';
import { Font, Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../providers/ToastProvider';

// Pick your own star sign. We never ask for a birthday.
export default function SignModal() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [sign, setSign] = useState<Sign | null>(user?.sign ?? null);
  const [busy, setBusy] = useState(false);
  async function save(next: Sign | null) {
    setBusy(true);
    try { await updateUser({ sign: next }); goBack(); }
    catch (e: any) { toast.show(e?.message ?? 'Not saved. Try again.', 'error'); setBusy(false); }
  }
  return (
    <Sheet solid title="Your star sign" footer={
      <View style={{ gap: 8 }}>
        <Button label="Save" busy={busy} disabled={!sign || sign === user?.sign} onPress={() => save(sign)} />
        {user?.sign ? <Button label="Remove my sign" kind="glass" disabled={busy} onPress={() => save(null)} /> : null}
      </View>}>
      <T color={Ink.soft}>You get a new line every day, just for fun. People who open your profile see your sign and your line. So do your circles, except where you use another name.</T>
      <View style={s.grid} accessibilityRole="radiogroup">
        {SIGNS.map(({ id, name, dates }) => {
          const on = sign === id;
          return (
            <Pressable key={id} accessibilityRole="radio" accessibilityLabel={`${name}, ${dates}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => setSign(id)} style={({ pressed }) => [s.one, on && { borderColor: Ink.text }, pressed && { opacity: 0.8 }]}>
              <Stars sign={id} width={78} />
              <View style={{ alignItems: 'center' }}>
                <T as="label" style={{ fontFamily: Font.strong }}>{name}</T>
                <T as="small" color={Ink.muted} style={{ fontSize: 13 }}>{dates}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  one: { flexGrow: 1, flexBasis: '45%', alignItems: 'center', gap: 10, paddingVertical: 16, borderRadius: 26, borderWidth: 2.5, borderColor: 'transparent', backgroundColor: Ink.raised },
});
