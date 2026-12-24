import React, { useEffect, useState } from 'react';
import { Button, Field, goBack, Sheet } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { checkUsername } from '../../data/api';
import { useToast } from '../../providers/ToastProvider';

export default function EditProfileModal() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const current = (user?.username ?? '').replace(/^@/, '');
  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(current);
  const [bio, setBio] = useState(user?.bio ?? '');
  const [taken, setTaken] = useState(false);
  const [free, setFree] = useState(false);
  const [busy, setBusy] = useState(false);

  const handle = username.trim().toLowerCase().replace(/^@/, '');
  const changed = handle !== current;
  const valid = !changed || /^[a-z0-9_]{3,24}$/.test(handle);

  useEffect(() => {
    setTaken(false);
    setFree(false);
    if (!changed || !valid) return;
    let live = true;
    const timer = setTimeout(() => {
      checkUsername(handle).then(({ available }) => {
        if (live) { setTaken(!available); setFree(available); }
      }).catch(() => {}); // saving checks again
    }, 500);
    return () => { live = false; clearTimeout(timer); };
  }, [handle, changed, valid]);

  async function save() {
    setBusy(true);
    try {
      await updateUser({ name: name.trim(), bio: bio.trim(), ...(changed ? { username: handle } : {}) });
      toast.show('Profile saved', 'success');
      goBack();
    } catch (e: any) {
      toast.show(e?.message ?? 'Profile not saved. Try again.', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title="Edit profile" footer={<Button label="Save profile" onPress={save} busy={busy} disabled={!name.trim() || !valid || taken} />}>
      <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={40} />
      <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false}
        error={!valid ? 'Use 3 to 24 letters, numbers or underscores.' : taken ? `@${handle} is taken.` : undefined}
        hint={free ? `@${handle} is free.` : 'Friends use this to invite you.'} />
      <Field label="Bio" value={bio} onChangeText={setBio} multiline maxLength={160} style={{ minHeight: 110, textAlignVertical: 'top' }} hint={`${160 - bio.length} characters left`} />
    </Sheet>
  );
}
