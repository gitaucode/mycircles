import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { WebView } from 'react-native-webview';
import { LinkInfo } from '../data/api';

export const playsHere = true;
export const showsWhole = true;

const SITE = process.env.EXPO_PUBLIC_INVITE_URL ?? 'https://my-circles-test.stephen-gitau.workers.dev';
const HEIGHT = { song: 152, list: 352 };
const others = new Set<(tapped: object) => void>(); // touching one player quiets the rest

// A tiny page around the real player. It passes our play, pause and sound on, and starts videos on mute.
const page = (src: string, service: string, title: string) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:transparent;overflow:hidden}iframe{width:100%;height:100%;border:0;display:block}</style></head><body>
<iframe id="f" src=${JSON.stringify(src)} title=${JSON.stringify(title).replace(/</g, '\\u003c')} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
<script>var f=document.getElementById('f'),tt=${service === 'tiktok'},yt=${service === 'youtube'},want='pause',loud=false;
function send(w){if(tt)f.contentWindow.postMessage({type:w,'x-tiktok-player':true},'https://www.tiktok.com');
if(yt)f.contentWindow.postMessage(JSON.stringify({event:'command',func:w==='mute'||w==='unMute'?w:w+'Video',args:[]}),'https://www.youtube-nocookie.com')}
window.tell=function(w){if(w==='play'||w==='pause')want=w;else loud=w==='unMute';send(w)};
addEventListener('message',function(e){if(e.origin!=='https://www.tiktok.com'||!e.data)return;
if(e.data.type==='onPlayerReady')send(loud?'unMute':'mute');if(e.data.type==='onStateChange'&&e.data.value===1&&want==='pause')send('pause')});
f.onload=function(){if(yt)setTimeout(function(){if(loud)send('unMute');send(want)},900)}</script></body></html>`;

export default function Player({ link, auto, fill, sound }: { link: LinkInfo; auto?: boolean; fill?: boolean; sound?: boolean }) {
  const box = useRef<View>(null);
  const web = useRef<WebView>(null);
  const window = useWindowDimensions();
  const [near, setNear] = useState(!auto);
  const [fresh, setFresh] = useState(0);
  const playing = useRef<boolean | null>(null), touched = useRef(false);
  const [me] = useState(() => ({}));
  const video = link.shape === 'tall' || link.shape === 'wide';
  const tell = (what: 'play' | 'pause' | 'mute' | 'unMute') => { if (video) web.current?.injectJavaScript(`window.tell&&tell('${what}');true;`); };

  // Play while at least half of it is on screen, and only on the screen you are looking at.
  useFocusEffect(useCallback(() => {
    if (!auto) return;
    const look = () => box.current?.measureInWindow((_x, y, _w, h) => {
      if (!h) return;
      if (y < window.height + 300 && y + h > -300) setNear(true);
      const shown = Math.min(y + h, window.height) - Math.max(y, 0) >= h / 2;
      if (shown !== playing.current) { playing.current = shown; tell(shown ? 'play' : 'pause'); }
    });
    look();
    const timer = setInterval(look, 350);
    return () => { clearInterval(timer); playing.current = null; tell('pause'); };
  }, [auto, window.height]));
  useEffect(() => { if (sound !== undefined) tell(sound ? 'unMute' : 'mute'); }, [sound]);
  useEffect(() => {
    const quiet = (tapped: object) => {
      if (tapped === me) { touched.current = true; return; }
      if (video) tell('pause'); else if (touched.current) { touched.current = false; setFresh((n) => n + 1); }
    };
    others.add(quiet);
    return () => { others.delete(quiet); };
  }, [video]);

  const src = new URL(link.embed);
  if (auto && link.service === 'tiktok') src.searchParams.set('loop', '1');
  if (link.service === 'youtube') { src.searchParams.set('enablejsapi', '1'); if (auto) src.searchParams.set('mute', '1'); }
  const size = link.shape === 'tall' ? { aspectRatio: 9 / 16 } : link.shape === 'wide' ? { aspectRatio: 16 / 9 }
    : { height: link.service === 'apple' ? (link.shape === 'song' ? 175 : 450) : HEIGHT[link.shape] };
  return (
    <View ref={box} collapsable={false} onTouchStart={() => others.forEach((quiet) => quiet(me))}
      style={[{ width: '100%', overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.35)' }, fill ? { height: '100%' } : [{ borderRadius: 14 }, size]]}>
      {near && (
        <WebView key={fresh} ref={web} source={{ html: page(src.toString(), link.service, link.title), baseUrl: SITE }} originWhitelist={['*']}
          style={{ flex: 1, backgroundColor: 'transparent', opacity: 0.99 }} scrollEnabled={false} overScrollMode="never" setSupportMultipleWindows={false}
          mediaPlaybackRequiresUserAction={false} allowsInlineMediaPlayback allowsFullscreenVideo javaScriptEnabled domStorageEnabled
          onLoadEnd={() => { if (sound) tell('unMute'); if (playing.current) tell('play'); else if (auto) tell('pause'); }}
          onShouldStartLoadWithRequest={(request) => {
            // Players load inside their frame. Anything that wants the whole page, like "Open in TikTok", opens outside.
            if (request.isTopFrame === false || request.url === 'about:blank' || request.url.startsWith(SITE)) return true;
            if (/^https:\/\//.test(request.url) && !request.url.startsWith(link.embed.split('?')[0])) { Linking.openURL(request.url).catch(() => {}); return false; }
            return /^https:\/\//.test(request.url);
          }} />
      )}
    </View>
  );
}
