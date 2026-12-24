import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatMessage, reactTo, deleteMessage, getBlocks, getMessages, getSocketTicket, markRead, postMessage } from '../data/api';

export type { ChatMessage };

const API_URL = process.env.EXPO_PUBLIC_API_URL;
const PAGE = 100;
// The socket delivers messages instantly. Polling only covers for it when it is down.
const POLL_OFFLINE_MS = 5000;
const POLL_CONNECTED_MS = 45000;

function merge(current: ChatMessage[], incoming: ChatMessage[]) {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const message of incoming) {
    // A late reply must not bring a deleted message back.
    if (byId.get(message.id)?.type !== 'deleted') byId.set(message.id, message);
  }
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
}

const asDeleted = (m: ChatMessage): ChatMessage => ({
  ...m, type: 'deleted', text: undefined, mediaId: undefined, mediaUrl: undefined, memoryCaption: undefined, replyTo: undefined, reactions: [],
});

export function useMessages(circleId: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Highest seq loaded without a gap. Only fetches move it, never a send or a socket event,
  // so another person's message can never be skipped.
  const cursor = useRef(0);
  const live = useRef<WebSocket | null>(null);
  const [typing, setTyping] = useState<Record<string, number>>({}); // user id: when it stops showing
  // The server leaves blocked people out of history. Live messages reach everyone, so filter those here.
  const blocked = useRef(new Set<string>());

  useEffect(() => {
    if (!circleId || !API_URL) { setIsLoading(false); return; }
    let active = true;
    let socket: WebSocket | null = null;
    let connected = false;
    let failures = 0;
    let pollTimer: ReturnType<typeof setTimeout>;
    let retryTimer: ReturnType<typeof setTimeout>;
    let loaded = false;

    getBlocks().then((list) => { blocked.current = new Set(list.map((b) => b.id)); }).catch(() => {});
    setMessages([]);
    setIsLoading(true);
    cursor.current = 0;

    async function sync() {
      try {
        // The latest page first load (and on reconnect, to pick up deletions).
        const latest = await getMessages(circleId);
        if (!active) return;
        const gap: ChatMessage[] = [];
        if (loaded && latest.length > 0 && latest[0].seq > cursor.current) {
          for (;;) {
            const page = await getMessages(circleId, cursor.current, PAGE);
            if (!active) return;
            gap.push(...page);
            if (page.length > 0) cursor.current = page[page.length - 1].seq;
            if (page.length < PAGE) break;
          }
        }
        if (latest.length > 0) cursor.current = Math.max(cursor.current, latest[latest.length - 1].seq);
        loaded = true;
        setMessages((prev) => {
          const deleted = new Set(latest.filter((m) => m.type === 'deleted').map((m) => m.id));
          return merge(prev.map((m) => (deleted.has(m.id) ? asDeleted(m) : m)), [...gap, ...latest]);
        });
        setError(null);
      } catch {
        if (active && !loaded) setError('Could not load messages. Trying again…');
      } finally {
        if (active) setIsLoading(false);
      }
    }

    function schedulePoll() {
      clearTimeout(pollTimer);
      pollTimer = setTimeout(async () => {
        await sync();
        if (active) schedulePoll();
      }, connected ? POLL_CONNECTED_MS : POLL_OFFLINE_MS);
    }

    async function connect() {
      try {
        const { ticket } = await getSocketTicket(circleId);
        if (!active) return;
        socket = new WebSocket(
          `${API_URL!.replace(/^http/, 'ws')}/circles/${circleId}/socket?ticket=${encodeURIComponent(ticket)}`,
        );
        live.current = socket;
        socket.onopen = () => {
          connected = true;
          failures = 0;
          sync(); // anything sent while we were connecting
          schedulePoll();
        };
        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(String(event.data));
            if (data.event === 'message' && !blocked.current.has(data.message.senderId)) setMessages((prev) => merge(prev, [data.message]));
            if (data.event === 'reactions') setMessages((prev) => prev.map((m) => (m.id === data.id ? { ...m, reactions: data.reactions } : m)));
            if (data.event === 'typing' && !blocked.current.has(data.userId)) setTyping((prev) => ({ ...prev, [data.userId]: Date.now() + 4000 }));
            if (data.event === 'message') setTyping(({ [data.message.senderId]: _done, ...rest }) => rest);
            if (data.event === 'deleted') {
              setMessages((prev) => prev.map((m) => (m.id === data.id ? asDeleted(m) : m)));
            }
          } catch { /* ignore anything that is not ours */ }
        };
        socket.onclose = retry;
      } catch {
        retry();
      }
    }

    function retry() {
      connected = false;
      if (!active) return;
      schedulePoll();
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, Math.min(30000, 1000 * 2 ** failures++));
    }

    sync();
    schedulePoll();
    connect();

    return () => {
      active = false;
      clearTimeout(pollTimer);
      clearTimeout(retryTimer);
      socket?.close();
    };
  }, [circleId]);

  // Having the chat open counts as reading it.
  const newest = messages.length > 0 ? messages[messages.length - 1].seq : 0;
  useEffect(() => {
    if (newest > 0) markRead(circleId, newest).catch(() => {});
  }, [circleId, newest]);

  // Throws when it fails, so the screen can keep what the person typed.
  const sendMessage = useCallback(
    async (text: string, type: string = 'text', memoryCaption?: string, mediaId?: string, voiceDuration?: string, replyTo?: string) => {
      const message = await postMessage(circleId, { type, text, memoryCaption, mediaId, voiceDuration, replyTo });
      setMessages((prev) => merge(prev, [message]));
    },
    [circleId],
  );

  const removeMessage = useCallback(async (id: string) => {
    await deleteMessage(id);
    setMessages((prev) => prev.map((m) => (m.id === id ? asDeleted(m) : m)));
  }, []);

  // Names fall away on their own when someone stops typing.
  useEffect(() => {
    const times = Object.values(typing);
    if (times.length === 0) return;
    const timer = setTimeout(() => setTyping((prev) => Object.fromEntries(Object.entries(prev).filter(([, until]) => until > Date.now()))),
      Math.max(50, Math.min(...times) - Date.now() + 20));
    return () => clearTimeout(timer);
  }, [typing]);
  const lastTyped = useRef(0);
  const sayTyping = useCallback(() => {
    if (Date.now() - lastTyped.current < 2500 || live.current?.readyState !== 1) return;
    lastTyped.current = Date.now();
    live.current.send('typing');
  }, []);

  const react = useCallback(async (id: string, emoji: string | null) => {
    const { reactions } = await reactTo(id, emoji);
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, reactions } : m)));
  }, []);

  const hideSender = useCallback((senderId: string) => {
    blocked.current.add(senderId);
    setMessages((prev) => prev.filter((m) => m.senderId !== senderId));
  }, []);

  return { typing: Object.keys(typing), sayTyping, react, hideSender, messages, isLoading, error, sendMessage, removeMessage };
}
