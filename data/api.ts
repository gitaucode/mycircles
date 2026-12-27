import type { Sign } from '../constants/sky';
import { Circle, Face } from './mockData';
import { getAuthToken } from './authStorage';

import { API_URL, SITE } from '../constants/server';

export class ApiError extends Error {
  constructor(message: string, public status: number, public field?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getAuthToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Clock': String(-new Date().getTimezoneOffset()), // minutes ahead of UTC, for things that change at your midnight
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new ApiError(errorBody?.message ?? `HTTP ${response.status}`, response.status, errorBody?.field);
  }

  return response.json();
}

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  email?: string | null;
  initials: string;
  gradientIndex: number;
  avatarId?: string;
  photoUri?: string | null;
  bio?: string | null;
  findable?: boolean;
  outside?: boolean;
  admin?: boolean;
  sign?: Sign;
  song?: LinkInfo; // the one on your page
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
};

export function registerUser(input: {
  name: string;
  username: string;
  email: string;
  password: string;
  gradientIndex?: number;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

// Asks for a code by email. The answer never says whether the address has an account.
export function forgotPassword(email: string) {
  return request<{ ok: true }>('/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) });
}
export function resetPassword(input: { email: string; code: string; password: string }): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/reset', { method: 'POST', body: JSON.stringify(input) });
}
export function changePassword(input: { current: string; password: string }) {
  return request<{ token: string }>('/users/me/password', { method: 'POST', body: JSON.stringify(input) });
}
// The link to reset a password only shows once the server is able to send email.
export function canResetByEmail(): Promise<boolean> {
  return request<{ email?: boolean }>('/health').then((h) => Boolean(h.email)).catch(() => false);
}

export function getMe(): Promise<AuthUser> {
  return request<AuthUser>('/users/me');
}

export async function getCircles(): Promise<Circle[]> {
  const circles = await request<Circle[]>('/circles');
  return circles.map((c) => ({ ...c, lastMessageAt: c.lastMessageTime }))
    // Busiest first, like any inbox.
    .sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''));
}

export function deleteCircle(circleId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/circles/${circleId}`, { method: 'DELETE' });
}

export type Member = AuthUser & { hasCircleProfile?: boolean; isOwner?: boolean; isModerator?: boolean };

export type CircleDetails = Circle & {
  members: Member[];
};

export function getCircleDetails(circleId: string): Promise<CircleDetails> {
  return request<CircleDetails>(`/circles/${circleId}`);
}

export function createCircle(input: {
  name: string;
  emoji?: string;
  vibe?: string;
  type?: Circle['type'];
  privacy?: Circle['privacy'];
  memberIds?: string[];
  gradientIndex?: number;
  listed?: boolean;
}): Promise<{ id: string; inviteToken: string }> {
  return request<{ id: string; inviteToken: string }>('/circles', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}



export function updateMe(input: {
  name?: string;
  bio?: string;
  findable?: boolean;
  outside?: boolean;
  username?: string;
  avatarId?: string;
  photoMediaId?: string | null;
  song?: string | null;
  sign?: Sign | null;
}): Promise<AuthUser> {
  return request<AuthUser>('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function checkUsername(username: string): Promise<{ available: boolean }> {
  return request<{ available: boolean }>(`/users/check-username?username=${encodeURIComponent(username)}`);
}

export function searchUsers(q: string): Promise<AuthUser[]> {
  return request<AuthUser[]>(`/users/search?q=${encodeURIComponent(q)}`);
}

export function addCircleMember(
  circleId: string,
  username: string,
): Promise<{ ok: boolean; status: 'invited' | 'member' }> {
  return request<{ ok: boolean; status: 'invited' | 'member' }>(`/circles/${circleId}/members`, {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
}

// Works before logging in. `circleId` is there only if you are already in the circle.
export type InvitePreview = { name: string; host: string; people: number; gradientIndex: number; coverUri?: string; circleId?: string };
export function previewInvite(token: string): Promise<InvitePreview> { return request<InvitePreview>(`/invite/${encodeURIComponent(token)}`); }
export function usernameIsFree(u: string) { return request<{ available: boolean; ideas: string[] }>(`/auth/username?u=${encodeURIComponent(u)}`); }

export function joinByInvite(
  token: string,
): Promise<{ circleId: string }> {
  return request<{ circleId: string }>(`/invite/${token}`, { method: 'POST' });
}

export type Plan = {
  id: string;
  circleId: string;
  title: string;
  date: string;
  time: string;
  location: string;
  tag: string;
  memberIds: string[];
  createdAt: string;
  createdBy?: string;
  startsAt?: string;
  opensAt?: string;
  revealsAt?: string;
  needed: number;
  phase: Phase;
  photoCount: number;
  myPhotoCount: number;
  songs: Song[];
  coverUri?: string;
};

// waiting: not the day yet, or too few people. open: the camera is on. revealed: photos are out.
export type Phase = 'none' | 'waiting' | 'open' | 'revealed' | 'missed';

export function getCirclePlans(circleId: string): Promise<Plan[]> {
  return request<Plan[]>(`/circles/${circleId}/plans`);
}

export function createPlan(
  circleId: string,
  input: { title: string; date: string; time?: string; location?: string; startsAt?: string; opensAt?: string; revealsAt?: string; needed?: number },
): Promise<{ id: string }> {
  return request<{ id: string }>(`/circles/${circleId}/plans`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function rsvpPlan(
  planId: string,
  status: 'in' | 'out' | 'maybe',
): Promise<{ ok: boolean; status: string }> {
  return request<{ ok: boolean; status: string }>(`/plans/${planId}/rsvp`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export type PlanRsvp = {
  user_id: string;
  status: 'in' | 'out' | 'maybe';
  name: string;
  initials: string;
  gradient_index: number;
  avatar_id?: string | null;
  photoUri?: string | null;
};

export function getPlanRsvps(planId: string): Promise<PlanRsvp[]> {
  return request<PlanRsvp[]>(`/plans/${planId}/rsvps`);
}

// Android often calls a photo an unknown file, so its label only counts when it says photo or sound.
const KINDS: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', heif: 'image/heif', m4a: 'audio/mp4', webm: 'audio/webm' };
const typeOf = (label: string, uri: string, given?: string) => [label, given ?? '', KINDS[uri.split(/[?#]/)[0].split('.').pop()?.toLowerCase() ?? ''] ?? ''].find((t) => /^(image|audio)\//.test(t)) ?? 'image/jpeg';

export async function uploadMedia(fileUri: string, mimeType?: string, circleId?: string): Promise<{ id: string; key: string }> {
  const token = await getAuthToken();
  const fileResp = await fetch(fileUri);
  const blob = await fileResp.blob();
  const response = await fetch(`${API_URL}/media`, {
    method: 'POST',
    headers: {
      // The file's own type wins: browsers record webm, phones record m4a.
      'Content-Type': typeOf(blob.type, fileUri, mimeType),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(circleId ? { 'X-Circle-Id': circleId } : {}),
    },
    body: blob,
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new ApiError(errorBody?.message ?? 'Could not upload the file', response.status);
  }
  return response.json();
}

export function syncPushToken(token: string | null): Promise<void> {
  return request<void>('/users/me/push-token', {
    method: 'PATCH',
    body: JSON.stringify({ pushToken: token }),
  });
}

export type CircleInvite = {
  circleId: string;
  name: string;
  emoji: string;
  invitedBy: string;
  memberCount: number;
};

export function getInvites(): Promise<CircleInvite[]> {
  return request<CircleInvite[]>('/invites');
}

export function answerInvite(circleId: string, accept: boolean): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/invites/${circleId}/${accept ? 'accept' : 'decline'}`, { method: 'POST' });
}

export type Reaction = { emoji: string; userIds: string[] };

export type ChatMessage = {
  id: string;
  seq: number;
  circleId: string;
  senderId: string;
  senderName: string;
  senderInitials: string;
  senderGradient: number;
  senderAvatarId?: string;
  senderPhotoUri?: string;
  type: 'text' | 'voice' | 'poll' | 'memory' | 'moment' | 'deleted';
  text?: string;
  voiceDuration?: string;
  memoryCaption?: string;
  mediaId?: string;
  mediaUrl?: string;
  planId?: string;
  sharedPost?: string; // a public post passed on to this circle
  stars?: Sign; // today's card, passed on to the chat
  replyTo?: { id: string; name: string; type: string; text?: string };
  story?: { userId: string; name: string; text?: string };
  reactions: Reaction[];
  timestamp: string;
};

export function getMessages(circleId: string, afterSeq?: number, limit = 50): Promise<ChatMessage[]> {
  const after = afterSeq === undefined ? '' : `&afterSeq=${afterSeq}`;
  return request<ChatMessage[]>(`/circles/${circleId}/messages?limit=${limit}${after}`);
}

export function postMessage(circleId: string, input: {
  type: string; text?: string; memoryCaption?: string; mediaId?: string; voiceDuration?: string; replyTo?: string; storyId?: string; postId?: string; sharedPost?: string; stars?: true;
}): Promise<ChatMessage> {
  return request<ChatMessage>(`/circles/${circleId}/messages`, { method: 'POST', body: JSON.stringify(input) });
}

export function deleteMessage(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/messages/${id}`, { method: 'DELETE' });
}

export function getSocketTicket(circleId: string): Promise<{ ticket: string }> {
  return request<{ ticket: string }>(`/circles/${circleId}/socket-ticket`, { method: 'POST' });
}

export function inviteLinkFor(token: string): string { return `${SITE}/invite/${token}`; }

export function markRead(circleId: string, seq: number): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/circles/${circleId}/read`, { method: 'POST', body: JSON.stringify({ seq }) });
}

export async function setCircleCover(circleId: string, photoUri: string): Promise<CircleDetails> {
  const { id } = await uploadMedia(photoUri, 'image/jpeg', circleId);
  return request<CircleDetails>(`/circles/${circleId}`, { method: 'PATCH', body: JSON.stringify({ coverMediaId: id }) });
}

export async function setCircleProfile(circleId: string, input: { name: string; avatarId?: string; photoUri?: string | null }): Promise<CircleDetails> {
  const { photoUri, name, avatarId } = input;
  let photoMediaId: string | null | undefined;
  if (!photoUri) photoMediaId = null;
  else if (!photoUri.startsWith(`${API_URL}/media/`)) photoMediaId = (await uploadMedia(photoUri, undefined, circleId)).id;
  return request<CircleDetails>(`/circles/${circleId}/me`, { method: 'POST', body: JSON.stringify({ name, avatarId: avatarId ?? null, photoMediaId }) });
}
export function clearCircleProfile(circleId: string): Promise<CircleDetails> {
  return request<CircleDetails>(`/circles/${circleId}/me`, { method: 'DELETE' });
}
export function removeMember(circleId: string, userId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/circles/${circleId}/members/${userId}`, { method: 'DELETE' });
}
export type BlockedPerson = { id: string; name: string; initials: string; gradientIndex: number };
export function getBlocks(): Promise<BlockedPerson[]> { return request<BlockedPerson[]>('/blocks'); }
export function blockUser(userId: string, circleId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/blocks', { method: 'POST', body: JSON.stringify({ userId, circleId }) });
}
export function unblockUser(userId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/blocks/${userId}`, { method: 'DELETE' });
}
export function reportUser(input: { userId: string; circleId: string; messageId?: string; reason: string }): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/reports', { method: 'POST', body: JSON.stringify(input) });
}
export function deleteAccount(password: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>('/users/me/delete', { method: 'POST', body: JSON.stringify({ password }) });
}

export function reactTo(messageId: string, emoji: string | null): Promise<{ reactions: Reaction[] }> {
  return request<{ reactions: Reaction[] }>(`/messages/${messageId}/reaction`, { method: 'POST', body: JSON.stringify({ emoji }) });
}
export function deletePlan(id: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/plans/${id}`, { method: 'DELETE' });
}

export type MomentPhoto = { id: string; url: string; mine: boolean; userId: string; name: string; likes: number; liked: boolean; at: string; face: Face };
export type Moment = {
  id: string; circleId: string; circleName: string; title: string; location?: string; phase: Phase; startsAt?: string; opensAt?: string; revealsAt?: string;
  needed: number; going: number; photoCount: number; peopleCount: number; maxEach: number; photos: MomentPhoto[]; songs: Song[];
};
export type ActiveMoment = { id: string; title: string; circleId: string; circleName: string; phase: Phase; photoCount: number; revealsAt: string; coverUri?: string };

export function getMoment(planId: string): Promise<Moment> { return request<Moment>(`/plans/${planId}/moment`); }
export function getActiveMoments(): Promise<ActiveMoment[]> { return request<ActiveMoment[]>('/moments/active'); }
export async function addMomentPhoto(planId: string, circleId: string, photoUri: string, mimeType?: string): Promise<void> {
  const { id } = await uploadMedia(photoUri, mimeType, circleId);
  await request(`/plans/${planId}/photos`, { method: 'POST', body: JSON.stringify({ mediaId: id }) });
}
export function removeMomentPhoto(id: string): Promise<{ ok: boolean }> { return request<{ ok: boolean }>(`/moment-photos/${id}`, { method: 'DELETE' }); }
export function likeMomentPhoto(id: string, liked: boolean): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/moment-photos/${id}/like`, { method: 'POST', body: JSON.stringify({ liked }) });
}

export type LinkInfo = {
  service: 'tiktok' | 'spotify' | 'apple' | 'youtube'; shape: 'tall' | 'wide' | 'song' | 'list'; isSong: boolean;
  url: string; embed: string; title: string; by?: string; thumb?: string;
};
export type Song = LinkInfo & { userId: string; from: string };

const seen = new Map<string, Promise<LinkInfo>>();
export function getLink(url: string): Promise<LinkInfo> {
  const known = seen.get(url);
  if (known) return known;
  const found = request<LinkInfo>(`/links?url=${encodeURIComponent(url)}`);
  seen.set(url, found);
  found.catch(() => setTimeout(() => seen.delete(url), 60_000)); // let it try again later
  return found;
}
export function setPlanSong(planId: string, url: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/plans/${planId}/song`, { method: 'PUT', body: JSON.stringify({ url }) });
}
export function removePlanSong(planId: string): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`/plans/${planId}/song`, { method: 'DELETE' });
}

// ── Home, stories, music, watch ──────────────────────────────────────────────

export type Person = { id: string; name: string; face: Face };
export type StoryItem = {
  id: string; circleId: string; circleName: string; kind: 'photo' | 'text' | 'free'; text?: string; tone: number; photoUri?: string; song?: LinkInfo;
  from: Person; mine: boolean; seen: boolean; at: string; seenBy?: string[];
  free?: { startsAt: string; needed: number; joined: Person[]; planId?: string; going: boolean };
};
export type Ring = { circleId: string; count: number; unseen: number; latest: string; last: Person };
export type Tally = { emoji: string; count: number; mine: boolean };
type PostBody = { kind: 'photo' | 'link' | 'text'; id: string; at: string; from: Person; photoUri?: string; url?: string; link?: LinkInfo; text?: string; replies: number };
export type CirclePost = PostBody & { public?: undefined; circleId: string; circleName: string; reactions: Reaction[]; sharedPost?: string };
// `from.id` is a username here, never the id used inside circles.
// `repost`: what this one passes on, null once that is gone. Without `text` it is only a pointer. `outside`: a link to it opens without an account.
// `until`: a ghost post, gone after that. `held`: only you see it until someone has looked at the photo. `sensitive`: blurred until tapped.
export type PublicPost = PostBody & { public: true; mine: boolean; hidden: boolean; held?: boolean; sensitive?: boolean; until?: string; tally: Tally[]; reposts?: number; reposted?: boolean; outside?: boolean; repost?: PublicPost | null };
export type PostItem = CirclePost | PublicPost;
export type FeedItem = { kind: 'moment'; id: string; circleId: string; circleName: string; at: string; title: string; photoCount: number; covers: string[] } | PostItem;
export type OpenPlan = { id: string; circleId: string; circleName: string; title: string; when: string; location: string; going: number };
export type FeedPage = { items: FeedItem[]; next: string | null };
export type Home = FeedPage & { stories: Ring[]; free: StoryItem[]; plans: OpenPlan[] };
export type Track = LinkInfo & { pickedBy: string[]; at: string; votes: number; myVote: boolean };
export type Playlist = { circleId: string; count: number; thumbs: string[]; latest: Track; top?: Track };
export type WatchItem = { id: string; circleId: string; circleName: string; at: string; from: Person; link: LinkInfo; text?: string; reactions: Reaction[] };
export type PastMoment = { id: string; title: string; circleName: string; photoCount: number; startsAt: string; coverUri: string };

const post = <R,>(path: string, body: unknown) => request<R>(path, { method: 'POST', body: JSON.stringify(body) });
export const getHome = () => request<Home>('/home');
export const getFeed = (before: string) => request<FeedPage>(`/feed?before=${encodeURIComponent(before)}`);

// Reaching past your circles.
export type PublicPage = { items: PublicPost[]; next: string | null };
export type PostComment = { id: string; at: string; text: string; mine: boolean; from: Person };
export type DayStars = { sign: Sign; line: string; day: string };
export type OpenPerson = Person & { username: string; bio?: string; song?: LinkInfo; stars?: DayStars };
export type FoundCircle = { id: string; name: string; about?: string; people: number; state: 'in' | 'asked' | 'out'; gradientIndex: number; coverUri?: string };
export type JoinAsk = { circleId: string; circleName: string; at: string; from: OpenPerson };
export type OpenReport = { id: string; kind: 'message' | 'post' | 'comment' | 'person'; reason: string; text?: string; at: string; against: number; hidden: boolean; canRemove: boolean; canBlur?: boolean; name: string; photoUri?: string };
export const getPublic = (before = '~') => request<PublicPage>(`/public?before=${encodeURIComponent(before)}`);
export const addPublicPost = (input: { text?: string; mediaId?: string; sensitive?: boolean; ghost?: number }) => post<PublicPost>('/public', input);
export const getPost = (id: string) => request<{ post: PostItem; comments: PostComment[] }>(`/posts/${id}`);
export const addPublicComment = (id: string, text: string) => post<PostComment>(`/posts/${id}/comments`, { text });
export const repostPublic = (id: string, text?: string) => post<{ ok: boolean }>(`/posts/${id}/repost`, { text });
export const undoRepost = (id: string) => request<{ ok: boolean }>(`/posts/${id}/repost`, { method: 'DELETE' });
export const deletePublicPost = (id: string) => request<{ ok: boolean }>(`/posts/${id}`, { method: 'DELETE' });
export const deletePublicComment = (id: string) => request<{ ok: boolean }>(`/comments/${id}`, { method: 'DELETE' });
export const reactToPublic = (id: string, emoji: string | null) => post<{ tally: Tally[] }>(`/posts/${id}/reaction`, { emoji });
export const discover = (q: string) => request<{ circles: FoundCircle[]; people: OpenPerson[] }>(`/discover?q=${encodeURIComponent(q)}`);
export const askToJoin = (circleId: string) => post<{ state: FoundCircle['state'] }>(`/circles/${circleId}/ask`, {});
export const cancelAsk = (circleId: string) => request<{ ok: boolean }>(`/circles/${circleId}/ask`, { method: 'DELETE' });
export const getAsks = () => request<JoinAsk[]>('/asks');
export const answerAsk = (ask: JoinAsk, yes: boolean) => post<{ ok: boolean }>(`/asks/${ask.circleId}/${ask.from.username}/${yes ? 'accept' : 'decline'}`, {});
export const setModerator = (circleId: string, userId: string, moderator: boolean) => request<{ ok: boolean }>(`/circles/${circleId}/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ moderator }) });
export const setListing = (circleId: string, listed: boolean, about: string) => post<{ ok: boolean }>(`/circles/${circleId}/listing`, { listed, about });
export const getPerson = (username: string, before = '~') => request<{ person: OpenPerson; mine: boolean; together: string[]; posts: PublicPage }>(`/people/${username}?before=${encodeURIComponent(before)}`);
export const blockOpenly = (username: string) => post<{ ok: boolean }>(`/people/${username}/block`, {});
export const reportOpenly = (input: { kind: 'post' | 'comment' | 'person'; id: string; reason: string }) => post<{ ok: boolean }>('/public/report', input);
export const getReports = () => request<OpenReport[]>('/admin/reports');
export const closeReport = (id: string, remove: boolean, blur = false) => post<{ ok: boolean }>(`/admin/reports/${id}`, { remove, blur });

export const getStories = (circleId: string) => request<StoryItem[]>(`/circles/${circleId}/stories`);
export const seeStory = (id: string, circleId: string) => post<{ ok: boolean }>(`/stories/${id}/seen`, { circleId });
export const deleteStory = (id: string) => request<{ ok: boolean }>(`/stories/${id}`, { method: 'DELETE' });
export const joinFree = (id: string, circleId: string, going: boolean) => post<{ ok: boolean; planId?: string }>(`/stories/${id}/join`, { circleId, going });
export const addStory = (input: {
  kind: StoryItem['kind']; circleIds: string[]; text?: string; mediaId?: string; song?: string; tone?: number; needed?: number;
  date?: string; time?: string; startsAt?: string; opensAt?: string; revealsAt?: string;
}) => post<{ id: string }>('/stories', input);
export const getPlaylist = (circleId: string) => request<{ songs: Track[]; top?: Track; lastWeek?: Track }>(`/circles/${circleId}/music`);
export const voteSong = (circleId: string, url: string | null) => post<{ ok: boolean }>(`/circles/${circleId}/vote`, { url });
export const getWatch = () => request<WatchItem[]>('/watch');
export const getMyMoments = () => request<PastMoment[]>('/moments/mine');

export type Upcoming = { id: string; circleId: string; circleName: string; title: string; location: string; startsAt: string; phase: Phase; going: number; needed: number; hasSong: boolean };
export type You = { stars?: DayStars; counts: { circles: number; plans: number; photos: number }; upcoming: Upcoming[]; posts: FeedPage; songs: (LinkInfo & { at: string; plan?: string })[] };
export const getYou = () => request<You>('/you');
export const getMyPosts = (before: string) => request<FeedPage>(`/you/posts?before=${encodeURIComponent(before)}`);

// ─── Today's stars ────────────────────────────────────────────────────────────
// `card` is null until you and at least one more person here have picked a sign, or when the circle has it switched off.
export type CircleStars = { off: boolean; day: string; shared: boolean; card: { sign: Sign; line: string; people: (Person & { sign: Sign; line: string })[] } | null };
export const getStars = (circleId: string) => request<CircleStars>(`/circles/${circleId}/stars`);
export const setStarsOff = (circleId: string, off: boolean) => request<{ off: boolean }>(`/circles/${circleId}/stars`, { method: 'PUT', body: JSON.stringify({ off }) });
export const shareStars = (circleId: string) => postMessage(circleId, { type: 'text', stars: true });

// ─── Private chats ────────────────────────────────────────────────────────────
// `asked`: you wrote first and they have not said yes. `asks`: they wrote to you. `gone`: their account was deleted.
export type DirectState = 'open' | 'asked' | 'asks' | 'gone';
// `person.id` is who they are inside this chat. No username means they are only known to you by a circle name.
export type DirectThread = { id: string; state: DirectState; person: Person & { username?: string } };
export type DirectChat = DirectThread & { at: string; unread: number; last: string };
export const getDirects = () => request<{ chats: DirectChat[]; asks: DirectChat[] }>('/direct');
export const getDirect = (id: string) => request<DirectThread>(`/direct/${id}`);
export const getDirectPeople = () => request<(Person & { username: string })[]>('/direct/people');
export const startDirect = (who: { username: string } | { circleId: string; userId: string }) => post<DirectThread>('/direct', who);
export const answerDirect = (id: string, yes: boolean) => post<DirectThread>(`/direct/${id}/${yes ? 'accept' : 'decline'}`, {});
