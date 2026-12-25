import React, { useState } from 'react';
import { Button, Field, goBack, Sheet, T } from '../../components/ui';
import { Ink } from '../../constants/theme';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../data/api';
import { useToast } from '../../providers/ToastProvider';

export default function ChangePasswordModal() {
  const { changePassword } = useAuth();
  const toast = useToast();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [wrong, setWrong] = useState(''); // about the current password
  const [busy, setBusy] = useState(false);
  const ready = current.length >= 6 && password.length >= 6;

  async function save() {
    if (!ready || busy) return;
    setBusy(true);
    setError(''); setWrong('');
    try {
      await changePassword({ current, password });
      toast.show('Password changed', 'success');
      goBack();
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 403) setWrong(e.message);
      else setError(e instanceof ApiError ? e.message : 'Not changed. Check your connection and try again.');
    } finally { setBusy(false); }
  }
  return (
    <Sheet title="Change password" footer={<Button label="Change password" busy={busy} disabled={!ready} onPress={save} />}>
      <T color={Ink.soft}>You stay logged in here. Every other phone and browser is logged out.</T>
      <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="password" error={wrong} />
      <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="new-password" hint="At least 6 characters." error={error} onSubmitEditing={save} />
    </Sheet>
  );
}
