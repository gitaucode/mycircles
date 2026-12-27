import { isLight } from '../lib/look';

// Photos bring the colour. Everything on top is plain text and soft surfaces.
// `text` is the front colour, `white` the page behind it, so a solid button is white on night and black on day.
// `hot` is coral for words, `on` is anything sitting on coral, `quote` is small print inside your own bubble.
export const Night = {
  text: '#FFFFFF', muted: '#B9B6C0', dim: '#8D8A95', line: '#2A2831', wash: '#26242B', white: '#0F0E12', raised: '#1D1B21', bar: '#141318',
  field: '#211F27', input: 'rgba(255,255,255,0.09)', pressed: '#2C2A33', pop: '#2C2A33', chosen: '#3A3742', off: '#4A4653', quote: '#55505F', gold: '#FFC24B', goldBack: '#2A2417',
  danger: '#FF6B5E', accent: '#FF5A3C', hot: '#FF5A3C', on: '#FFFFFF', dot: '#FF4B33', glass: 'rgba(255,255,255,0.15)', glassEdge: 'rgba(255,255,255,0.2)',
  bubble: 'rgba(255,255,255,0.15)', slab: 'rgba(46,42,54,0.82)', chip: 'rgba(29,27,33,0.85)', track: 'rgba(255,255,255,0.3)', soft: 'rgba(255,255,255,0.78)', veil: '10,8,14',
};
const Day: typeof Night = {
  text: '#15131A', muted: '#6B6575', dim: '#77717F', line: '#E4E0EC', wash: '#E9E6F0', white: '#F7F5FB', raised: '#FFFFFF', bar: '#FFFFFF',
  field: '#ECE9F2', input: '#FFFFFF', pressed: '#EFECF5', pop: '#FFFFFF', chosen: '#D3CEDD', off: '#C5BFD0', quote: '#C9C4D3', gold: '#946000', goldBack: '#FFF0CF',
  danger: '#C9321F', accent: '#FF5A3C', hot: '#CF3818', on: '#FFFFFF', dot: '#FF4B33', glass: 'rgba(21,19,26,0.07)', glassEdge: 'rgba(21,19,26,0.1)',
  bubble: 'rgba(255,255,255,0.9)', slab: '#FFFFFF', chip: 'rgba(255,255,255,0.95)', track: 'rgba(21,19,26,0.2)', soft: 'rgba(21,19,26,0.72)', veil: '247,245,251',
};
export const Ink = isLight ? Day : Night;
// The night version of a colour, for things that sit on a photo.
const nightOf = new Map(Object.entries(Day).filter(([, value]) => value !== '#FFFFFF').map(([key, value]) => [value, Night[key as keyof typeof Night]]));
export const toNight = (color: string) => (isLight ? nightOf.get(color) ?? color : color);

export const Font = { regular: 'Geist_400Regular', medium: 'Geist_500Medium', strong: 'Geist_600SemiBold' };

// Soft backs for people who have not picked a picture, so two of them never look alike.
const SOFT = [
  ['#E4DDFB', '#4B2FA0'], ['#FBDCD6', '#95281B'], ['#D2ECEF', '#0B5661'], ['#FAE8B8', '#6E4C00'],
  ['#FAD9E7', '#8D1B51'], ['#D9E5FC', '#1C479F'], ['#D5EDDE', '#13592F'], ['#FBE0CC', '#803605'],
];
export const softOf = (index?: number) => SOFT[Math.abs(index ?? 0) % SOFT.length];

// Backs for circles with no photo and nobody with a picture yet.
const GLOW = [['#7D4BD9', '#241145'], ['#D9583F', '#3B120F'], ['#1C8C99', '#07272E'], ['#D79A2B', '#3A230A'],
  ['#D2477F', '#3A0E27'], ['#3E70DE', '#0F1C47'], ['#2D9A63', '#0A2B1D'], ['#D9743A', '#391A0B']] as const;
export const glowOf = (index?: number) => GLOW[Math.abs(index ?? 0) % GLOW.length];
