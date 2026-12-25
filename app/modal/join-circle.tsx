import React, { useState } from 'react';
import { router } from 'expo-router';
import { Button, Field, Sheet, T } from '../../components/ui';
import { Ink } from '../../constants/theme';
import { ApiError, previewInvite } from '../../data/api';

export default function JoinCircleModal() {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function join() {
    if (!code.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      await previewInvite(code.trim()); // a wrong link is caught here, where it can be fixed
      router.replace(`/invite/${encodeURIComponent(code.trim())}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title="Join a circle" footer={<Button label="Continue" onPress={join} busy={busy} disabled={!code.trim()} />}>
      <T color={Ink.soft}>Paste the link or code someone sent you. Links stop working after 7 days, so ask for a new one if yours is old.</T>
      <Field label="Invite link or code" value={code} autoCapitalize="none" autoCorrect={false} autoFocus error={error} returnKeyType="go" onSubmitEditing={join}
        onChangeText={(t) => setCode(t.match(/invite\/([A-Za-z0-9_-]+)/)?.[1] ?? t)} />
    </Sheet>
  );
}
