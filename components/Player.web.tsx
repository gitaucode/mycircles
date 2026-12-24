import React from 'react';
import { LinkInfo } from '../data/api';

export const playsHere = true;
const HEIGHT = { song: 152, list: 352 };

export default function Player({ link }: { link: LinkInfo }) {
  const size = link.shape === 'tall' ? { aspectRatio: '9 / 16' } : link.shape === 'wide' ? { aspectRatio: '16 / 9' }
    : { height: link.service === 'apple' ? (link.shape === 'song' ? 175 : 450) : HEIGHT[link.shape] };
  return (
    <iframe src={link.embed} title={link.title} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
      style={{ width: '100%', border: 0, display: 'block', borderRadius: 14, background: '#000', ...size }} />
  );
}
