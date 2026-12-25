import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import CoverPicker from '../../components/CoverPicker';
import { Button, goBack, Sheet } from '../../components/ui';
import { setCircleCover } from '../../data/api';
import { useCircles } from '../../hooks/useCircles';
import { useToast } from '../../providers/ToastProvider';

// Changes the photo of a circle you are already in.
export default function CoverModal() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { circles, refresh } = useCircles();
  const toast = useToast();
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const circle = circles.find((c) => c.id === id);
  async function save() {
    if (!photo) return;
    setBusy(true);
    try { await setCircleCover(id, photo); await refresh(); goBack(); }
    catch (e: any) { toast.show(e?.message ?? 'Cover not saved. Try again.', 'error'); setBusy(false); }
  }
  return (
    <Sheet solid title="Cover photo" footer={<Button label="Use this cover" busy={busy} disabled={!photo} onPress={save} />}>
      <CoverPicker name={circle?.name ?? ''} value={photo ?? circle?.coverUri} onChange={setPhoto} />
    </Sheet>
  );
}
