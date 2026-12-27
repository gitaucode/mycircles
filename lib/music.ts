import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { LinkInfo } from '../data/api';
import { hush, onHush } from './quiet';

// Songs come from Apple's open music search, asked straight from the phone because Apple turns our server away.
// It gives a 30 second clip of each song. They are streamed when tapped, never saved.
const API = 'https://itunes.apple.com';
const clips = new Map<string, string>(); // Apple's number for a song, and where its clip is

const numberOf = (url: string) => url.match(/^https:\/\/music\.apple\.com\/[a-z]{2}\/(?:album\/[^?]*\?i=|song\/(?:[^/]+\/)?)(\d{5,15})/)?.[1];
export const hasClip = (link?: LinkInfo | null) => Boolean(link && link.service === 'apple' && link.isSong && numberOf(link.url));

async function ask(path: string, signal?: AbortSignal): Promise<any> {
  // Apple counts requests per internet address, and phone networks share those, so a refusal often clears in a moment.
  for (let tries = 0; ; tries++) {
    const response = await fetch(`${API}${path}`, { signal });
    if (response.ok) return response.json();
    if (tries === 2) throw new Error('busy');
    await new Promise((done) => setTimeout(done, 900 * (tries + 1)));
    if (signal?.aborted) throw new Error('left');
  }
}
function read(row: any): LinkInfo | null {
  const url = typeof row?.trackViewUrl === 'string' ? row.trackViewUrl.replace(/[?&]uo=\d+/, '') : '';
  const id = numberOf(url);
  if (!id || typeof row.trackName !== 'string' || !row.previewUrl) return null;
  clips.set(id, row.previewUrl);
  return { service: 'apple', shape: 'song', isSong: true, url, embed: url.replace('https://', 'https://embed.'), title: row.trackName, by: row.artistName, thumb: row.artworkUrl100?.replace('100x100', '300x300') };
}
const list = (rows: any[]) => {
  const seen = new Set<string>();
  return rows.map(read).filter((x): x is LinkInfo => { const key = `${x?.title} ${x?.by}`.toLowerCase(); if (!x || seen.has(key)) return false; seen.add(key); return true; });
};
const searched = new Map<string, LinkInfo[]>();
export async function searchSongs(words: string, signal?: AbortSignal): Promise<LinkInfo[]> {
  const key = words.toLowerCase();
  if (!searched.has(key)) searched.set(key, list((await ask(`/search?media=music&entity=song&limit=30&country=us&term=${encodeURIComponent(words)}`, signal)).results ?? []));
  return searched.get(key)!;
}

let popular: Promise<LinkInfo[]> | null = null;
export function popularSongs(): Promise<LinkInfo[]> {
  popular ??= (async () => {
    const ids = ((await ask('/us/rss/topsongs/limit=25/json')).feed?.entry ?? []).map((e: any) => e?.id?.attributes?.['im:id']).filter(Boolean);
    return ids.length ? list((await ask(`/lookup?country=us&id=${ids.join(',')}`)).results ?? []) : [];
  })().catch((e) => { popular = null; throw e; });
  return popular;
}
async function clipOf(link: LinkInfo): Promise<string> {
  const id = numberOf(link.url)!;
  if (!clips.has(id)) (await ask(`/lookup?id=${id}&country=${link.url.slice(24, 26)}`)).results?.forEach(read);
  const clip = clips.get(id);
  if (!clip) throw new Error('none');
  return clip;
}

// The cover at the size it is shown.
export const art = (link: LinkInfo, px: number) => link.thumb?.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, `/${px}x${px}bb.jpg`);
// Where to hear all of it. Spotify and YouTube have no link for the same song, so they open on a search for it.
export const wholeSong = (link: LinkInfo) => {
  const words = encodeURIComponent(`${link.title} ${link.by ?? ''}`.trim());
  return { apple: link.url, spotify: `https://open.spotify.com/search/${words}`, youtube: `https://music.youtube.com/search?q=${words}` };
};

type State = { song: LinkInfo | null; queue: LinkInfo[]; playing: boolean; loading: boolean; failed: boolean };
type Time = { at: number; long: number };
const NOTHING: State = { song: null, queue: [], playing: false, loading: false, failed: false };
let state = NOTHING, time: Time = { at: 0, long: 30 };
const listeners = new Set<() => void>(), clocks = new Set<() => void>();
const set = (next: Partial<State>) => { state = { ...state, ...next }; listeners.forEach((tell) => tell()); };
const setTime = (next: Time) => { time = next; clocks.forEach((tell) => tell()); };
export const useMusic = () => useSyncExternalStore((tell) => { listeners.add(tell); return () => { listeners.delete(tell); }; }, () => state, () => NOTHING);
export const useMusicTime = () => useSyncExternalStore((tell) => { clocks.add(tell); return () => { clocks.delete(tell); }; }, () => time, () => time);

const ME = {};
let player: AudioPlayer | null = null, turn = 0, done = false;
function ready(): AudioPlayer {
  if (player) return player;
  const made = createAudioPlayer(null, { updateInterval: 200 });
  made.addListener('playbackStatusUpdate', (s) => {
    if (!state.song || state.loading) return;
    if (s.isLoaded) setTime({ at: s.currentTime, long: s.duration > 1 ? s.duration : 30 });
    if (s.didJustFinish) { if (!done) { done = true; ended(); } return; }
    if (s.playing !== state.playing && !s.isBuffering) set({ playing: s.playing });
  });
  onHush((who) => { if (who !== ME) pause(); });
  return player = made;
}
function ended() {
  const next = state.queue[state.queue.findIndex((x) => x.url === state.song?.url) + 1];
  if (next) { play(next, state.queue); return; }
  player?.pause(); player?.seekTo(0).catch(() => {});
  set({ playing: false }); setTime({ at: 0, long: time.long });
}
function start() {
  done = false;
  hush(ME);
  // Browsers answer with a promise that fails when they want a tap first.
  Promise.resolve(player!.play() as unknown).then(() => {}, () => set({ playing: false }));
  set({ playing: true, loading: false, failed: false });
}
// Tapping the song that is on pauses it. `queue` is what comes after it.
export async function play(song: LinkInfo, queue: LinkInfo[] = [], again = false) {
  if (!again && state.song?.url === song.url && !state.failed && state.queue === queue) return toggle();
  const mine = ++turn;
  const audio = ready();
  audio.pause();
  set({ song, queue: queue.filter(hasClip), playing: false, loading: true, failed: false }); setTime({ at: 0, long: 30 });
  try {
    if (Platform.OS !== 'web') setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
    const uri = await clipOf(song);
    if (mine !== turn) return;
    audio.replace({ uri });
    start();
  } catch { if (mine === turn) set({ loading: false, playing: false, failed: true }); }
}
export function toggle() {
  if (!state.song || state.loading) return;
  if (state.failed) { play(state.song, state.queue, true); return; }
  if (state.playing) pause(); else start();
}
export function pause() { if (state.loading) { turn++; set({ loading: false, failed: true }); } if (state.playing) { player?.pause(); set({ playing: false }); } }
export function resume() { if (state.song && !state.playing && !state.loading) toggle(); }
export function stop() { turn++; player?.pause(); state = NOTHING; set({}); }
export function skip(by: 1 | -1) {
  const i = state.queue.findIndex((x) => x.url === state.song?.url), to = state.queue[i + by];
  if (by < 0 && (time.at > 4 || !to)) { seek(0); return; }
  if (to) play(to, state.queue);
}
export function seek(part: number) { const at = Math.max(0, Math.min(0.98, part)) * time.long; done = false; player?.seekTo(at).catch(() => {}); setTime({ at, long: time.long }); }
export const isOn = (song: LinkInfo) => state.song?.url === song.url;
