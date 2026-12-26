import AsyncStorage from '@react-native-async-storage/async-storage';

// Which half of the feed you are looking at, so a new post starts out going to the same place.
export type Side = 'circles' | 'everyone';
let side: Side = 'circles';
export const feedSide = () => side;
export const setFeedSide = (next: Side) => { side = next; };

// Who your last post was for. Posts started from the plus button begin there, so nobody who posts to friends goes public by accident.
const KEY = 'last_post_side';
let last: Side = 'everyone';
AsyncStorage.getItem(KEY).then((saved) => { if (saved === 'circles') last = saved; }).catch(() => {});
export const lastSide = () => last;
export const setLastSide = (next: Side) => { last = next; AsyncStorage.setItem(KEY, next).catch(() => {}); };
