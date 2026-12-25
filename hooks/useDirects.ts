import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import { DirectChat, getDirects, startDirect } from '../data/api';
import { useToast } from '../providers/ToastProvider';

type Directs = { chats: DirectChat[]; asks: DirectChat[] };
let known: Directs | null = null;
const heard = new Set<() => void>();
const keep = (next: Directs | null) => { known = next; heard.forEach((tell) => tell()); };
export const forgetDirects = () => keep(null); // when someone else logs in on this phone

// Your private chats, shared by the Chats page and the dot on its tab.
export function useDirects() {
  const directs = useSyncExternalStore((tell) => { heard.add(tell); return () => { heard.delete(tell); }; }, () => known, () => null);
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(async () => {
    try { keep(await getDirects()); setFailed(false); return true; } catch { setFailed(true); return false; }
  }, []);
  return { directs, failed, refresh };
}
export function useDirectsInBackground(on: boolean) {
  const { refresh } = useDirects();
  useEffect(() => {
    if (!on) return;
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => clearInterval(timer);
  }, [on, refresh]);
}

// Opens the private chat with someone, from wherever they are shown.
export function useMessagePerson() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function message(who: { username: string } | { circleId: string; userId: string }) {
    if (busy) return;
    setBusy(true);
    try { router.push(`/circle/${(await startDirect(who)).id}/chat`); }
    catch (e: any) { toast.show(e?.status === 404 ? 'You can’t message them.' : e?.message ?? 'That did not work. Try again.', 'error'); }
    finally { setBusy(false); }
  }
  return { message, busy };
}
