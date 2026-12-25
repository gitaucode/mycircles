import { useSyncExternalStore } from 'react';
import { ActiveMoment, Home } from '../data/api';

// How many plans want something from you, for the dot on the Circles tab.
let count = 0;
const heard = new Set<() => void>();
export function setWaiting(home: Pick<Home, 'free' | 'plans'>, cameras: ActiveMoment[]) {
  const next = cameras.filter((c) => c.phase === 'open').length + home.free.filter((f) => !f.mine && !f.free!.going).length + home.plans.length;
  if (next !== count) { count = next; heard.forEach((tell) => tell()); }
}
export const useWaiting = () => useSyncExternalStore((tell) => { heard.add(tell); return () => { heard.delete(tell); }; }, () => count, () => 0);
