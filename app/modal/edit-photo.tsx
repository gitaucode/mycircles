import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import Studio, { StudioHandle } from '../../components/Studio';
import { Button, goBack, T } from '../../components/ui';
import { Ink } from '../../constants/theme';
import { asFile, asText, canSend, currentJob, sendOut } from '../../lib/photoEditor';
import { useToast } from '../../providers/ToastProvider';

const SLOW = 20_000;

// Filters, frames, stickers and words. Opened with editPhoto(), which waits for the picture that comes back.
export default function EditPhoto() {
  const [job] = useState(currentJob);
  const toast = useToast();
  const studio = useRef<StudioHandle>(null);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState('');
  const [again, setAgain] = useState(0);
  useEffect(() => { if (!job) goBack(); return () => job?.finish(null); }, [job]); // leaving any other way counts as no picture
  useEffect(() => {
    if (open || failed) return;
    const timer = setTimeout(() => setFailed('The editor needs a better connection.'), SLOW);
    return () => clearTimeout(timer);
  }, [open, failed, again]);
  useEffect(() => {
    if (Platform.OS === 'web' || !open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { studio.current?.tell({ type: 'back' }); return true; });
    return () => sub.remove();
  }, [open]);

  const hear = useCallback(async (message: any) => {
    if (!job) return;
    try {
      if (message.type === 'ready') studio.current?.tell({ type: 'start', photos: await Promise.all(job.photos.map(asText)), know: job.know, tab: job.tab, canSend });
      else if (message.type === 'open') setOpen(true);
      else if (message.type === 'failed') setFailed('That photo would not open.');
      else if (message.type === 'close') goBack();
      else if (message.type === 'pick') {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsMultipleSelection: true, selectionLimit: message.most });
        if (!result.canceled) studio.current?.tell({ type: 'more', photos: await Promise.all(result.assets.slice(0, message.most).map((a) => asText(a.uri))) });
      } else if (message.type === 'send') await sendOut(await asFile(message.image));
      else if (message.type === 'done') { job.finish({ uri: await asFile(message.image), width: message.width, height: message.height, mimeType: 'image/jpeg' }); goBack(); }
    } catch (e: any) { if (message.type === 'ready') setFailed('That photo would not open.'); else toast.show(e?.message ?? 'That did not work. Try again.', 'error'); }
  }, [job]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Ink.white }} edges={['top', 'bottom']}>
      {failed ? (
        <View style={s.failed}>
          <T as="heading" style={{ textAlign: 'center' }}>{failed}</T>
          <Button label="Try again" onPress={() => { setFailed(''); setOpen(false); setAgain((n) => n + 1); }} />
          <Button label="Go back" kind="quiet" onPress={goBack} />
        </View>
      ) : <Studio key={again} ref={studio} onMessage={hear} onFail={() => setFailed('Could not open the editor. Check your connection.')} />}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({ failed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 30 } });
