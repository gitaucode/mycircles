import React, { useEffect, useState } from 'react';
import { Image, ImageProps } from 'react-native';

// Our own photos come in two smaller sizes: s for faces and thumbnails, m for everything else. Files on the phone and other sites' pictures are left alone.
export const sized = (uri: string, size: 's' | 'm') => (/\/media\/[^/?]+\?exp=/.test(uri) ? `${uri}&size=${size}` : uri);

// Fetches photos you are about to see, one after another so they never hold up the ones on screen.
const fetched = new Set<string>();
let queue = Promise.resolve();
export function ahead(uris: (string | null | undefined)[], size: 's' | 'm' = 'm') {
  for (const uri of uris) {
    const from = uri && sized(uri, size);
    if (!from || from === uri || fetched.has(from)) continue;
    fetched.add(from);
    queue = queue.then(() => Image.prefetch(from)).then(() => {}, () => { fetched.delete(from); });
  }
}

const WAITS = [800, 2500, 6000];

// A picture that tries again when it fails, so one bad moment on the network does not leave a hole.
export default function Pic({ uri, size = 'm', onError, ...rest }: Omit<ImageProps, 'source'> & { uri: string; size?: 's' | 'm' }) {
  const [tries, setTries] = useState(0), [failed, setFailed] = useState(false);
  useEffect(() => { setTries(0); setFailed(false); }, [uri]);
  useEffect(() => {
    if (!failed || tries >= WAITS.length) return;
    const wait = setTimeout(() => { setFailed(false); setTries(tries + 1); }, WAITS[tries]);
    return () => clearTimeout(wait);
  }, [failed, tries]);
  const from = sized(uri, size);
  // A new address each time, or the phone hands back the same failure.
  return <Image {...rest} key={tries} source={{ uri: tries && from !== uri ? `${from}&try=${tries}` : from }} onError={(e) => { setFailed(true); onError?.(e); }} />;
}
