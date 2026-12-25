import React, { useState } from 'react';
import { Action, ActionMenu, Confirm } from '../components/ui';
import { blockOpenly, blockUser, reportOpenly, reportUser } from '../data/api';
import { useToast } from '../providers/ToastProvider';

type Target = { userId: string; name: string; messageId?: string; kind?: 'post' | 'comment' };
const REASONS = ['Bullying or harassment', 'Hate or threats', 'Sexual content', 'Spam or scam', 'Someone may be in danger', 'Something else'];

// Report and block, the same way wherever they appear. Render `safety` once on the screen.
// With no circle it is about something public, and `userId` is a username.
export function useSafety(circleId: string | null, onBlocked: (userId: string) => void, direct = false) {
  const toast = useToast();
  const [reporting, setReporting] = useState<Target | null>(null);
  const [blocking, setBlocking] = useState<Target | null>(null);

  async function report(target: Target, reason: string) {
    try {
      if (circleId) await reportUser({ userId: target.userId, circleId, messageId: target.messageId, reason });
      else await reportOpenly({ kind: target.kind ?? 'person', id: target.kind ? target.messageId! : target.userId, reason });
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
      await (circleId ? blockUser(target.userId, circleId) : blockOpenly(target.userId));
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
        text={direct ? 'Neither of you can message the other, and you will not see each other’s public posts. They are not told.' : circleId ? "You will stop seeing their messages in every circle, and they cannot invite you. They can still see yours in circles you share, so leave the circle if you do not want that." : 'You will not see each other’s public posts or comments, and they cannot invite you or ask to join your circles.'} />
    </>
  );
  return { actionsFor, safety };
}
