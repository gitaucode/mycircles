import React, { useState } from 'react';
import { Action, ActionMenu, Confirm } from '../components/ui';
import { blockUser, reportUser } from '../data/api';
import { useToast } from '../providers/ToastProvider';

type Target = { userId: string; name: string; messageId?: string };
const REASONS = ['Bullying or harassment', 'Hate or threats', 'Sexual content', 'Spam or scam', 'Someone may be in danger', 'Something else'];

// Report and block, the same way wherever they appear. Render `safety` once on the screen.
export function useSafety(circleId: string, onBlocked: (userId: string) => void) {
  const toast = useToast();
  const [reporting, setReporting] = useState<Target | null>(null);
  const [blocking, setBlocking] = useState<Target | null>(null);

  async function report(target: Target, reason: string) {
    try {
      await reportUser({ userId: target.userId, circleId, messageId: target.messageId, reason });
      toast.show(`Report sent. ${target.name} will not be told.`, 'success');
    } catch (e: any) {
      toast.show(e?.message ?? 'Report not sent. Try again.', 'error');
    }
  }
  async function block() {
    const target = blocking;
    setBlocking(null);
    if (!target) return;
    try {
      await blockUser(target.userId, circleId);
      onBlocked(target.userId);
      toast.show(`${target.name} is blocked`, 'success');
    } catch (e: any) {
      toast.show(e?.message ?? 'Could not block. Try again.', 'error');
    }
  }

  const actionsFor = (target: Target): Action[] => [
    { label: 'Report', icon: 'flag-outline', onPress: () => setReporting(target) },
    { label: `Block ${target.name}`, icon: 'ban-outline', danger: true, onPress: () => setBlocking(target) },
  ];
  const safety = (
    <>
      <ActionMenu title="What is wrong?" onClose={() => setReporting(null)}
        actions={reporting && REASONS.map((reason) => ({ label: reason, icon: 'flag-outline' as const, onPress: () => report(reporting, reason) }))} />
      <Confirm open={Boolean(blocking)} title={`Block ${blocking?.name}?`} action="Block" onYes={block} onNo={() => setBlocking(null)}
        text="You will stop seeing their messages in every circle, and they cannot invite you. They can still see yours in circles you share, so leave the circle if you do not want that." />
    </>
  );
  return { actionsFor, safety };
}
