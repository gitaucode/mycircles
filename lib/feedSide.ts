// Which half of the feed you are looking at, so a new post starts out going to the same place.
export type Side = 'circles' | 'everyone';
let side: Side = 'circles';
export const feedSide = () => side;
export const setFeedSide = (next: Side) => { side = next; };
