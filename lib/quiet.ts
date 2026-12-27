// One thing makes sound at a time. Whoever starts calls hush, and everyone else stops.
const heard = new Set<(who: unknown) => void>();
export const onHush = (quiet: (who: unknown) => void) => { heard.add(quiet); return () => { heard.delete(quiet); }; };
export const hush = (who: unknown) => heard.forEach((quiet) => quiet(who));
