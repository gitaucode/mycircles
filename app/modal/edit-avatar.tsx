import React, { useState } from 'react';
import { Button, goBack, Sheet } from '../../components/ui';
import PicturePicker, { Picture } from '../../components/PicturePicker';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../providers/ToastProvider';

export default function EditAvatarModal() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [picture, setPicture] = useState<Picture>({ avatarId: user?.avatarId, photoUri: user?.photoUri });
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await updateUser(picture);
      toast.show('Photo saved', 'success');
      goBack();
    } catch (e: any) {
      toast.show(e?.message ?? 'Photo not saved. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title="Your photo" footer={<Button label="Save photo" onPress={save} busy={busy} disabled={!picture.avatarId && !picture.photoUri} />}>
      <PicturePicker user={user} value={picture} onChange={setPicture} />
    </Sheet>
  );
}
