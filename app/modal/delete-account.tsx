import React, { useState } from 'react';
import { router } from 'expo-router';
import { Button, Field, Sheet, T } from '../../components/ui';
import { useAuth } from '../../contexts/AuthContext';
import { deleteAccount } from '../../data/api';

export default function DeleteAccountModal() {
  const { logout } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function erase() {
    setBusy(true);
    setError('');
    try {
      await deleteAccount(password);
      await logout();
      router.replace('/');
    } catch (e: any) {
      setError(e?.message ?? 'Account not deleted. Try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title="Delete account" footer={<Button label="Delete my account" kind="danger" busy={busy} disabled={password.length < 6} onPress={erase} />}>
      <T>This erases your profile, photos, voice notes and messages from every circle. You cannot undo it.</T>
      <T>Circles you started pass to the person who has been there longest. Circles with only you in them are deleted.</T>
      <Field label="Your password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="password" error={error} />
    </Sheet>
  );
}
