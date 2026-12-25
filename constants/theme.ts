// Photos bring the colour. Everything on top is white text and frosted glass.
// `text` is the front colour, `white` the page behind it, so a solid button is white on night.
export const Ink = {
  text: '#FFFFFF', muted: '#B9B6C0', line: '#2C2A31', wash: '#26242B', white: '#0F0E12', raised: '#1D1B21',
  danger: '#FF6B5E', accent: '#FF5A3C', dot: '#FF4B33', glass: 'rgba(255,255,255,0.15)', glassEdge: 'rgba(255,255,255,0.2)', soft: 'rgba(255,255,255,0.78)',
};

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
