import { supabase } from './supabase';
import type { Restaurant } from './types';

export type Group = { id: string; name: string; invite_code: string; created_by: string };
export type Member = { user_id: string; display_name: string | null };
export type Session = {
  id: string;
  group_id: string;
  created_by: string;
  status: 'voting' | 'decided';
  candidates: Restaurant[];
  winner: (Restaurant & { reason?: string }) | null;
  created_at: string;
  kind?: 'vote' | 'random' | 'plan';
  plan?: SharedPlan | null;
};

/** A date plan sent to a group to approve or swap. */
export type SharedPlan = {
  steps: { role: 'dinner' | 'activity'; place: Restaurant; start: string; end: string; perPerson: number }[];
  total: number;
  people: number;
  miles: number | null;
};
export type PlanChoice = 'approve' | 'swap_dinner' | 'swap_activity';
export const PLAN_CHOICES: PlanChoice[] = ['approve', 'swap_dinner', 'swap_activity'];
export type Vote = { session_id: string; user_id: string; place_id: string; vote: 1 | -1 };

export async function myGroups(): Promise<Group[]> {
  const { data, error } = await supabase.from('groups').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as Group[];
}

export async function createGroup(name: string): Promise<Group> {
  const { data, error } = await supabase.from('groups').insert({ name }).select().single();
  if (error) throw error;
  return data as Group;
}

export async function joinGroup(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_group', { code });
  if (error) throw error;
  return data as string;
}

export async function leaveGroup(groupId: string) {
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from('group_members').delete().match({ group_id: groupId, user_id: u.user?.id });
  if (error) throw error;
}

export async function getGroup(id: string): Promise<Group> {
  const { data, error } = await supabase.from('groups').select('*').eq('id', id).single();
  if (error) throw error;
  return data as Group;
}

export async function groupMembers(groupId: string): Promise<Member[]> {
  const { data: rows, error } = await supabase.from('group_members').select('user_id').eq('group_id', groupId);
  if (error) throw error;
  const ids = rows.map((r) => r.user_id as string);
  const { data: profiles } = await supabase.from('profiles').select('id, display_name').in('id', ids);
  const names = new Map((profiles ?? []).map((p) => [p.id, p.display_name as string | null]));
  return ids.map((id) => ({ user_id: id, display_name: names.get(id) ?? null }));
}

export async function latestSession(groupId: string): Promise<Session | null> {
  const { data, error } = await supabase
    .from('group_sessions')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as Session | null;
}

export async function startSession(groupId: string, candidates: Restaurant[]): Promise<Session> {
  const { data, error } = await supabase
    .from('group_sessions')
    .insert({ group_id: groupId, candidates })
    .select()
    .single();
  if (error) throw error;
  return data as Session;
}

export async function startPlanSession(groupId: string, plan: SharedPlan): Promise<Session> {
  const { data, error } = await supabase
    .from('group_sessions')
    .insert({ group_id: groupId, candidates: [], kind: 'plan', plan })
    .select()
    .single();
  if (error) throw error;
  return data as Session;
}

/** One answer per person: approve, or ask to swap one half. */
export async function choosePlan(sessionId: string, userId: string, choice: PlanChoice) {
  const { error: delErr } = await supabase.from('group_votes').delete().match({ session_id: sessionId, user_id: userId });
  if (delErr) throw delErr;
  const { error } = await supabase.from('group_votes').insert({ session_id: sessionId, place_id: choice, vote: 1 });
  if (error) throw error;
}

/** The group's creator removes someone (they can rejoin only with the code, so rotate it if needed). */
export async function removeMember(groupId: string, userId: string) {
  const { error } = await supabase.from('group_members').delete().match({ group_id: groupId, user_id: userId });
  if (error) throw error;
}

export async function sessionVotes(sessionId: string): Promise<Vote[]> {
  const { data, error } = await supabase.from('group_votes').select('*').eq('session_id', sessionId);
  if (error) throw error;
  return data as Vote[];
}

export async function castVote(sessionId: string, placeId: string, vote: 1 | -1) {
  const { error } = await supabase.from('group_votes').upsert({ session_id: sessionId, place_id: placeId, vote });
  if (error) throw error;
}

export async function decideSession(sessionId: string, winner: Restaurant & { reason?: string }) {
  const { error } = await supabase.from('group_sessions').update({ status: 'decided', winner }).eq('id', sessionId);
  if (error) throw error;
}

/** Tally: most yes votes wins; ties broken by fewest no votes, then random. */
export function tally(candidates: Restaurant[], votes: Vote[]) {
  const rows = candidates.map((c) => {
    const v = votes.filter((x) => x.place_id === c.id);
    return { restaurant: c, yes: v.filter((x) => x.vote === 1).length, no: v.filter((x) => x.vote === -1).length };
  });
  rows.sort((a, b) => b.yes - a.yes || a.no - b.no);
  return rows;
}

export function pickWinner(candidates: Restaurant[], votes: Vote[]): (Restaurant & { reason: string }) | null {
  const rows = tally(candidates, votes);
  if (!rows.length) return null;
  const best = rows.filter((r) => r.yes === rows[0].yes && r.no === rows[0].no);
  const w = best[Math.floor(Math.random() * best.length)];
  const reason =
    w.yes === 0 ? 'Nobody voted yes — picked at random' : best.length > 1 ? `Tie at ${w.yes} yes — coin flip` : `${w.yes} yes vote${w.yes === 1 ? '' : 's'}`;
  return { ...w.restaurant, reason };
}

/** Subscribe to vote and session changes for a group. Returns unsubscribe. */
export function subscribeGroup(groupId: string, sessionId: string | null, onChange: () => void) {
  const ch = supabase
    .channel(`group-${groupId}-${sessionId ?? 'none'}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_sessions', filter: `group_id=eq.${groupId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members', filter: `group_id=eq.${groupId}` }, onChange);
  if (sessionId) {
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'group_votes', filter: `session_id=eq.${sessionId}` }, onChange);
  }
  ch.subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}
