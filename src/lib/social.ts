import { supabase } from './supabase';

export type Friend = { user_id: string; display_name: string | null; status: 'pending' | 'accepted'; incoming: boolean; since: string };
export type Notice = { id: string; type: string; title: string; body: string; data: { url?: string }; read_at: string | null; created_at: string };
export type InviteKind = 'plan' | 'place' | 'event' | 'custom';
export type RSVP = 'invited' | 'in' | 'out' | 'swap';
export type Invite = {
  id: string;
  created_by: string;
  title: string;
  kind: InviteKind;
  payload: Record<string, unknown>;
  starts_at: string | null;
  note: string | null;
  status: 'open' | 'locked' | 'cancelled';
  created_at: string;
};
export type InviteMember = { user_id: string; status: RSVP; note: string | null; display_name: string | null };

const uid = async () => (await supabase.auth.getUser()).data.user?.id ?? null;
const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

// ───────── friends ─────────
export async function myFriendCode(): Promise<string | null> {
  const { data, error } = await supabase.rpc('my_friend_code');
  fail(error);
  return data as string | null;
}

export async function listFriends(): Promise<Friend[]> {
  const { data, error } = await supabase.rpc('my_friends');
  fail(error);
  return (data ?? []) as Friend[];
}

/** 'sent' | 'accepted' | 'already' */
export async function addFriend(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('send_friend_request', { code: code.trim().toUpperCase() });
  fail(error);
  return data as string;
}

export async function respondFriend(other: string, accept: boolean) {
  const { error } = await supabase.rpc('respond_friend_request', { other, accept });
  fail(error);
}

export async function removeFriend(other: string) {
  const me = await uid();
  const { error } = await supabase
    .from('friendships')
    .delete()
    .or(`and(requester.eq.${me},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${me})`);
  fail(error);
}

export async function blockUser(other: string) {
  const { error } = await supabase.rpc('block_user', { other });
  fail(error);
}

export const friendDeepLink = (code: string) => `eenymeeny://friend/${code}`;

// ───────── invites ─────────
export async function createInvite(i: { title: string; kind: InviteKind; payload?: object; startsAt?: Date | null; note?: string; friendIds: string[] }) {
  const { data, error } = await supabase.rpc('create_invite', {
    ttl: i.title.slice(0, 120),
    what: i.kind,
    body: i.payload ?? {},
    starts: i.startsAt?.toISOString() ?? null,
    msg: i.note ?? '',
    friend_ids: i.friendIds,
  });
  fail(error);
  return data as string;
}

export async function getInvite(id: string): Promise<{ invite: Invite; members: InviteMember[] }> {
  const [{ data: inv, error: e1 }, { data: rows, error: e2 }] = await Promise.all([
    supabase.from('invites').select('*').eq('id', id).single(),
    supabase.from('invite_members').select('user_id, status, note').eq('invite_id', id),
  ]);
  fail(e1);
  fail(e2);
  const ids = [(inv as Invite).created_by, ...(rows ?? []).map((r) => r.user_id as string)];
  const { data: names } = await supabase.from('profiles').select('id, display_name').in('id', ids);
  const name = new Map((names ?? []).map((n) => [n.id as string, n.display_name as string | null]));
  return {
    invite: { ...(inv as Invite), payload: { ...(inv as Invite).payload, ownerName: name.get((inv as Invite).created_by) ?? null } },
    members: (rows ?? []).map((r) => ({ ...(r as Omit<InviteMember, 'display_name'>), display_name: name.get(r.user_id as string) ?? null })),
  };
}

export async function myInvites(): Promise<(Invite & { mine: boolean; myStatus: RSVP | null })[]> {
  const me = await uid();
  const { data, error } = await supabase.from('invites').select('*, invite_members(user_id, status)').order('created_at', { ascending: false }).limit(50);
  fail(error);
  return (data ?? []).map((i: Invite & { invite_members: { user_id: string; status: RSVP }[] }) => ({
    ...i,
    mine: i.created_by === me,
    myStatus: i.invite_members.find((m) => m.user_id === me)?.status ?? null,
  }));
}

export async function rsvp(inviteId: string, answer: Exclude<RSVP, 'invited'>, note?: string) {
  const { error } = await supabase.rpc('rsvp', { inv: inviteId, answer, msg: note ?? null });
  fail(error);
}

export async function updateInvite(inviteId: string, status: Invite['status'] | null, payload?: object, startsAt?: Date) {
  const { error } = await supabase.rpc('update_invite', { inv: inviteId, new_status: status, body: payload ?? null, starts: startsAt?.toISOString() ?? null });
  fail(error);
}

// ───────── inbox ─────────
export async function listNotices(): Promise<Notice[]> {
  const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100);
  fail(error);
  return (data ?? []) as Notice[];
}

export async function markAllRead() {
  const me = await uid();
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', me).is('read_at', null);
  fail(error);
}

export async function unreadCount(): Promise<number> {
  const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null);
  return count ?? 0;
}

export function subscribeInbox(userId: string, onChange: () => void) {
  const ch = supabase
    .channel(`inbox-${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export async function savePushToken(token: string, platform: string) {
  const { error } = await supabase.from('push_tokens').upsert({ token, platform, updated_at: new Date().toISOString() });
  fail(error);
}
