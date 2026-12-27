import Pic from '../components/Pic';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Button, Confirm, goBack, IconButton, T } from '../components/ui';
import { Ink } from '../constants/theme';
import { closeReport, getReports, OpenReport } from '../data/api';
import { ago } from '../lib/ago';
import { useToast } from '../providers/ToastProvider';

const WHAT = { message: 'A message', post: 'A public post', comment: 'A public comment', person: 'A person' };

// Only for whoever looks after the app. The server checks that too.
export default function ReportsScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [reports, setReports] = useState<OpenReport[] | null>(null);
  const [removing, setRemoving] = useState<OpenReport | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => { getReports().then((r) => { setReports(r); setFailed(false); }).catch(() => setFailed(true)); }, []);
  useFocusEffect(load);
  async function close(report: OpenReport, remove: boolean, blur = false) {
    setRemoving(null);
    try { await closeReport(report.id, remove, blur); toast.show(remove ? 'Removed' : blur ? 'Up, and blurred' : 'Report closed', 'success'); load(); }
    catch (e: any) { toast.show(e?.message ?? 'That did not work. Try again.', 'error'); }
  }
  return (
    <View style={{ flex: 1, backgroundColor: Ink.white }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: -4 }}><IconButton icon="chevron-back" label="Back" onPress={goBack} /><T as="title" accessibilityRole="header">Reports</T></View>
        {!reports && (failed ? <Button label="Could not load. Try again" kind="quiet" onPress={load} /> : <ActivityIndicator color={Ink.text} />)}
        {reports?.length === 0 && <T color={Ink.soft} style={{ textAlign: 'center', padding: 30 }}>Nothing to look at. Reports from anyone show up here.</T>}
        {reports?.map((r) => (
          <View key={r.id} style={{ gap: 10, padding: 16, borderRadius: 24, backgroundColor: Ink.raised }}>
            <View>
              <T as="heading">{r.reason}</T>
              <T as="small" color={Ink.muted}>{WHAT[r.kind]} from {r.name}, {ago(r.at)}</T>
            </View>
            {r.text ? <T>{r.text}</T> : null}
            {r.photoUri ? <Pic uri={r.photoUri} accessibilityLabel="The reported photo" resizeMode="cover" style={{ width: '100%', aspectRatio: 1.2, borderRadius: 16 }} /> : null}
            {r.against > 1 || r.hidden ? <T as="small" color={Ink.hot}>{r.against > 1 ? `${r.against} open reports about this person. ` : ''}{r.hidden ? 'Hidden until you decide.' : ''}</T> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {r.canRemove && <Button label="Remove it" kind="danger" onPress={() => setRemoving(r)} style={{ flex: 1, minHeight: 46 }} />}
              <Button label={r.canRemove ? (r.hidden ? 'Let it up' : 'Leave it up') : 'Close report'} kind="quiet" onPress={() => close(r, false)} style={{ flex: 1, minHeight: 46 }} />
              {r.canBlur && r.canRemove && <Button label="Keep it, but blurred" icon="eye-off-outline" kind="quiet" onPress={() => close(r, false, true)} style={{ width: '100%', minHeight: 46 }} />}
            </View>
          </View>
        ))}
      </ScrollView>
      <Confirm open={Boolean(removing)} title="Remove it for everyone?" text="It is deleted and cannot be brought back." action="Remove" onYes={() => close(removing!, true)} onNo={() => setRemoving(null)} />
    </View>
  );
}
