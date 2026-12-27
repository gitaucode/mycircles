import { router } from 'expo-router';
import type { LinkInfo } from '../data/api';

// Opens the song search over the page you are on, and gives back what was picked, or nothing if they left.
type Job = { action: string; finish: (song: LinkInfo | null) => void };
let job: Job | null = null;
export const currentPick = () => job;
export const pickSong = (action: string) => new Promise<LinkInfo | null>((resolve) => {
  const mine: Job = { action, finish: (song) => { if (job === mine) job = null; resolve(song); } };
  job = mine;
  router.push('/modal/song');
});

// Or pick one and then the circles it goes to. A song can come along already picked.
let given: LinkInfo | null = null;
export const takeGiven = () => { const song = given; given = null; return song; };
export function shareSong(song?: LinkInfo) { job = null; given = song ?? null; router.push('/modal/song'); }
