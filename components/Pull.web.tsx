import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ink } from '../constants/theme';
import { useToast } from '../providers/ToastProvider';

const FAR = 72; // how far to pull before letting go refreshes

// Pull to refresh for browsers, which have no such thing inside an app like this one.
// `under` is for pages that run up behind the clock. A refresh that returns false failed.
export default function Pull({ onRefresh, under, children }: { onRefresh: () => Promise<unknown> | void; under?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const say = useRef(toast); say.current = toast;
  const box = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null), badge = useRef<HTMLDivElement>(null);
  const run = useRef(onRefresh); run.current = onRefresh;
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  useEffect(() => {
    const el = box.current!;
    let from: { x: number; y: number } | null = null, pulling = false, by = 0;
    const place = (y: number, glide: boolean) => {
      by = y;
      for (const part of [page.current!, badge.current!]) part.style.transition = glide ? 'transform 220ms ease-out, opacity 220ms' : 'none';
      page.current!.style.transform = y ? `translateY(${y}px)` : '';
      badge.current!.style.transform = `translate(-50%, ${y - 52}px) rotate(${working.current ? 0 : Math.min(1, y / FAR) * 180}deg)`;
      badge.current!.style.opacity = String(Math.min(1, y / (FAR * 0.7)));
    };
    // Only from the very top, whatever it is you are touching.
    const atTop = (target: EventTarget | null) => {
      for (let node = target as HTMLElement | null; node && node !== el; node = node.parentElement) if (node.scrollTop > 0) return false;
      return true;
    };
    const start = (e: TouchEvent) => {
      from = !working.current && e.touches.length === 1 && atTop(e.target) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      pulling = false;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const down = e.touches[0].clientY - from.y, across = Math.abs(e.touches[0].clientX - from.x);
      if (!pulling) {
        if (down < -4 || across > 10) { from = null; return; } // scrolling or swiping sideways
        if (down < 10) return;
        if (!atTop(e.target)) { from = null; return; }
        pulling = true;
      }
      if (e.cancelable) e.preventDefault();
      place(Math.min(120, Math.max(0, down - 10) * 0.55), false);
    };
    const end = async () => {
      if (!pulling) { from = null; return; }
      from = null; pulling = false;
      if (by < FAR) { place(0, true); return; }
      working.current = true; setBusy(true); place(60, true);
      (navigator as any).vibrate?.(10);
      let fine = true;
      try { fine = (await Promise.all([run.current(), new Promise((done) => setTimeout(done, 500))]))[0] !== false; } catch { fine = false; }
      if (!fine) say.current.show('Could not refresh. Check your connection.', 'error');
      working.current = false; setBusy(false);
      if (page.current) place(0, true);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end);
    };
  }, []);

  const column = { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 } as const;
  return (
    <div ref={box} style={{ ...column, position: 'relative', overflow: 'hidden', overscrollBehaviorY: 'contain' }}>
      <div ref={badge} role="status" aria-label={busy ? 'Refreshing' : undefined}
        style={{ position: 'absolute', top: (under ? insets.top : 0) + 6, left: '50%', width: 40, height: 40, borderRadius: 20, background: Ink.text, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 5, opacity: 0, transform: 'translate(-50%, -52px)', pointerEvents: 'none' }}>
        {busy ? <ActivityIndicator color={Ink.white} size={20} /> : <Ionicons name="arrow-down" size={20} color={Ink.white} />}
      </div>
      <div ref={page} style={column}>{children}</div>
    </div>
  );
}
