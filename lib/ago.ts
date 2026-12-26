export function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  if (minutes < 48 * 60) return 'yesterday';
  return new Date(iso).toLocaleDateString([], minutes < 6 * 1440 ? { weekday: 'long' } : { day: 'numeric', month: 'short' });
}

// Worked out when you look, so "tomorrow" turns into "today" at midnight by itself.
export function soon(iso: string): string {
  const date = new Date(iso), time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const days = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0 && +date <= Date.now()) return days < 0 ? 'Since last night' : `Since ${time}`;
  if (days === 0) return `${date.getHours() >= 17 ? 'Tonight' : 'Today'}, ${time}`;
  return `${days === 1 ? 'Tomorrow' : date.toLocaleDateString([], { weekday: 'long' })}, ${time}`;
}

// For lists of chats: the time today, then the day.
export function listTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
  if (days <= 0) return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString([], days < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
}
// A link says nothing in a one-line preview, so it says what kind it is.
export const plainLinks = (text: string) => text.replace(/https?:\/\/(\S+)/g, (_, at) => (/tiktok/.test(at) ? 'a TikTok' : /spotify|music\./.test(at) ? 'a song' : /youtu/.test(at) ? 'a video' : 'a link'));
// How long something still has.
export function left(iso: string): string {
  const minutes = Math.ceil((Date.parse(iso) - Date.now()) / 60000);
  if (minutes <= 1) return '1 min left';
  if (minutes <= 60) return `${minutes} min left`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h left` : `${Math.round(hours / 24)} days left`;
}
