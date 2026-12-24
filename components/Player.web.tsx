import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { LinkInfo } from '../data/api';

export const playsHere = true;
// Someone saving data gets tap-to-play instead of videos that start by themselves.
export const showsWhole = !(typeof navigator !== 'undefined' && (navigator as any).connection?.saveData);

const HEIGHT = { song: 152, list: 352 };

// Browsers do not say which player is making sound, only which one was tapped last.
// So tapping into one quiets the others: videos pause, and a song's player starts afresh.
const others = new Set<(tapped: Element) => void>();
let watching = false;
function watchTaps() {
  if (watching) return;
  watching = true;
  window.addEventListener('blur', () => setTimeout(() => {
    const el = document.activeElement;
    if (el?.tagName === 'IFRAME') others.forEach((quiet) => quiet(el));
  }));
}

// `fill` stretches it over its parent. `sound` turns the volume on or off from outside.
export default function Player({ link, auto, fill, sound }: { link: LinkInfo; auto?: boolean; fill?: boolean; sound?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [near, setNear] = useState(!auto); // load just before it scrolls into view, not before
  const [fresh, setFresh] = useState(0);
  const inView = useRef(false), touched = useRef(false), onTop = useRef(true);
  const loud = useRef(sound); loud.current = sound;
  const video = link.shape === 'tall' || link.shape === 'wide';

  const tell = (what: 'play' | 'pause' | 'mute' | 'unMute') => {
    const to = frame.current?.contentWindow;
    if (!to || !video) return;
    if (link.service === 'tiktok') to.postMessage({ type: what, 'x-tiktok-player': true }, 'https://www.tiktok.com');
    else to.postMessage(JSON.stringify({ event: 'command', func: what === 'mute' || what === 'unMute' ? what : `${what}Video`, args: [] }), 'https://www.youtube-nocookie.com');
  };

  useEffect(() => {
    if (!auto || !box.current) return;
    const soon = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); soon.disconnect(); } }, { rootMargin: '300px' });
    const seen = new IntersectionObserver(([e]) => {
      const now = e.intersectionRatio >= 0.5;
      if (now === inView.current) return;
      inView.current = now;
      tell(now && onTop.current ? 'play' : 'pause');
    }, { threshold: [0, 0.5] });
    soon.observe(box.current); seen.observe(box.current);
    // It loads slightly early and starts itself, so keep it silent, and still until it is on screen.
    // Its own button turns the sound on.
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || e.origin !== 'https://www.tiktok.com' || !e.data) return;
      if (e.data.type === 'onPlayerReady') tell(loud.current ? 'unMute' : 'mute');
      if (e.data.type === 'onStateChange' && e.data.value === 1 && (!inView.current || !onTop.current)) tell('pause');
    };
    window.addEventListener('message', hear);
    return () => { soon.disconnect(); seen.disconnect(); window.removeEventListener('message', hear); };
  }, [auto]);

  // Another screen can open on top while this one is still there underneath.
  useFocusEffect(useCallback(() => {
    onTop.current = true;
    if (auto && inView.current) tell('play');
    return () => { onTop.current = false; tell('pause'); };
  }, [auto]));
  useEffect(() => { if (sound !== undefined) tell(sound ? 'unMute' : 'mute'); }, [sound]);

  useEffect(() => {
    watchTaps();
    const quiet = (tapped: Element) => {
      if (tapped === frame.current) { touched.current = true; return; }
      if (video) tell('pause');
      else if (touched.current) { touched.current = false; setFresh((n) => n + 1); }
    };
    others.add(quiet);
    return () => { others.delete(quiet); };
  }, [video]);

  const src = new URL(link.embed);
  if (auto && link.service === 'tiktok') { src.searchParams.set('loop', '1'); }
  if (auto && link.service === 'youtube') { src.searchParams.set('mute', '1'); src.searchParams.set('enablejsapi', '1'); }
  const size = link.shape === 'tall' ? { aspectRatio: '9 / 16' } : link.shape === 'wide' ? { aspectRatio: '16 / 9' }
    : { height: link.service === 'apple' ? (link.shape === 'song' ? 175 : 450) : HEIGHT[link.shape] };
  return (
    <div ref={box} style={{ width: '100%', borderRadius: fill ? 0 : 14, overflow: 'hidden', background: 'rgba(0,0,0,0.35)', ...(fill ? { height: '100%' } : size) }}>
      {near && (
        <iframe key={fresh} ref={frame} onLoad={() => { if (link.service === 'youtube' && loud.current) setTimeout(() => tell('unMute'), 900); }} src={src.href} title={link.title} allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
          style={{ width: '100%', height: '100%', border: 0, display: 'block', colorScheme: 'normal' }} />
      )}
    </div>
  );
}
