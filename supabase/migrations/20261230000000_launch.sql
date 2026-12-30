-- Eeny Meeny: launch additions
-- Taste quiz, feedback/reports, account deletion, group moderation, plan sharing, per-user API limits.

-- ───────────────────────── taste quiz ─────────────────────────
alter table public.profiles
  add column if not exists liked_cuisines text[] not null default '{}',
  add column if not exists liked_activities text[] not null default '{}',
  add column if not exists onboarded boolean not null default false;

-- ───────────────────────── feedback + reports ─────────────────────────
-- Questions/comments/concerns/bugs from Help, "something wrong with this place", and content reports.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null default auth.uid(),
  kind text not null check (kind in ('question','comment','concern','bug','place','group','user')),
  message text not null default '' check (char_length(message) <= 4000),
  reason text check (char_length(reason) <= 100),
  target_id text check (char_length(target_id) <= 200),   -- place id, group id or user id being reported
  target_name text check (char_length(target_name) <= 200),
  contact_email text check (char_length(contact_email) <= 320),
  app_version text,
  device text,
  status text not null default 'new' check (status in ('new','seen','done')),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
drop policy if exists "feedback insert own" on public.feedback;
create policy "feedback insert own" on public.feedback for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "feedback read own" on public.feedback;
create policy "feedback read own" on public.feedback for select to authenticated using (user_id = auth.uid());

-- ───────────────────────── account deletion ─────────────────────────
-- Deleting the auth user cascades to profile, visits, favorites, tags, memberships, votes and groups they own.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ───────────────────────── group moderation ─────────────────────────
-- Members can leave; the group's creator can also remove (block) a member.
drop policy if exists "members leave" on public.group_members;
drop policy if exists "members leave or owner removes" on public.group_members;
create policy "members leave or owner removes" on public.group_members for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.groups g where g.id = group_id and g.created_by = auth.uid()));

-- ───────────────────────── send a date plan to a group ─────────────────────────
alter table public.group_sessions
  add column if not exists kind text not null default 'vote' check (kind in ('vote','random','plan')),
  add column if not exists plan jsonb;
-- plan responses reuse group_votes with place_id = 'approve' | 'swap_dinner' | 'swap_activity'

-- ───────────────────────── per-user API limits (protects the Google bill) ─────────────────────────
create table if not exists public.api_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  kind text not null,
  count integer not null default 0,
  primary key (user_id, day, kind)
);
alter table public.api_usage enable row level security;  -- no client policies: only the server function touches it

create or replace function public.bump_usage(uid uuid, what text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into api_usage (user_id, day, kind, count) values (uid, current_date, what, 1)
  on conflict (user_id, day, kind) do update set count = api_usage.count + 1
  returning count into n;
  -- keep 90 days of counts (privacy policy); cheap, runs on each user's first search of the day
  if n = 1 then delete from api_usage where day < current_date - 90; end if;
  return n;
end $$;
revoke all on function public.bump_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.bump_usage(uuid, text) to service_role;

-- ═════════════════════════ friends, invites, notifications ═════════════════════════

-- every profile gets a shareable friend code (8 letters/numbers, no look-alikes)
create or replace function public.new_friend_code() returns text language sql volatile as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 8);
$$;
alter table public.profiles add column if not exists friend_code text unique default public.new_friend_code();
update public.profiles set friend_code = public.new_friend_code() where friend_code is null;

create table if not exists public.friendships (
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
alter table public.friendships enable row level security;
drop policy if exists "friendships read own" on public.friendships;
create policy "friendships read own" on public.friendships for select to authenticated
  using (requester = auth.uid() or addressee = auth.uid());
drop policy if exists "friendships delete own" on public.friendships;
create policy "friendships delete own" on public.friendships for delete to authenticated
  using (requester = auth.uid() or addressee = auth.uid());
-- inserts/updates only through the functions below

create table if not exists public.blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);
alter table public.blocks enable row level security;
drop policy if exists "blocks own" on public.blocks;
create policy "blocks own" on public.blocks for all to authenticated using (blocker = auth.uid()) with check (blocker = auth.uid());

create or replace function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from friendships where status = 'accepted'
    and ((requester = a and addressee = b) or (requester = b and addressee = a)));
$$;

create or replace function public.is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

-- ───────── notifications (in-app inbox; a trigger also sends a phone push) ─────────
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "notifications read own" on public.notifications;
create policy "notifications read own" on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists "notifications mark read" on public.notifications;
create policy "notifications mark read" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "notifications delete own" on public.notifications;
create policy "notifications delete own" on public.notifications for delete to authenticated using (user_id = auth.uid());

create or replace function public.notify(target uuid, kind text, ttl text, msg text, payload jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  if target is null or target = auth.uid() then return; end if;
  insert into notifications (user_id, type, title, body, data) values (target, kind, ttl, msg, payload);
end $$;
revoke all on function public.notify(uuid, text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.my_name() returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(display_name), ''), 'Someone') from profiles where id = auth.uid();
$$;

-- ───────── friend actions ─────────
create or replace function public.send_friend_request(code text) returns text
language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  select id into other from profiles where friend_code = upper(trim(code));
  if other is null then raise exception 'No one has that friend code'; end if;
  if other = auth.uid() then raise exception 'That’s your own code'; end if;
  if is_blocked(auth.uid(), other) then raise exception 'Can’t add this person'; end if;
  if are_friends(auth.uid(), other) then return 'already'; end if;
  -- they already asked you: accept
  if exists (select 1 from friendships where requester = other and addressee = auth.uid()) then
    update friendships set status = 'accepted' where requester = other and addressee = auth.uid();
    perform notify(other, 'friend_accepted', my_name() || ' accepted your friend request', '', jsonb_build_object('url', '/friends'));
    return 'accepted';
  end if;
  insert into friendships (requester, addressee) values (auth.uid(), other) on conflict do nothing;
  perform notify(other, 'friend_request', my_name() || ' wants to be friends', 'Tap to accept', jsonb_build_object('url', '/friends'));
  return 'sent';
end $$;

create or replace function public.respond_friend_request(other uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if accept then
    update friendships set status = 'accepted' where requester = other and addressee = auth.uid() and status = 'pending';
    if found then
      perform notify(other, 'friend_accepted', my_name() || ' accepted your friend request', '', jsonb_build_object('url', '/friends'));
    end if;
  else
    delete from friendships where requester = other and addressee = auth.uid();
  end if;
end $$;

create or replace function public.block_user(other uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from friendships where (requester = auth.uid() and addressee = other) or (requester = other and addressee = auth.uid());
  insert into blocks (blocker, blocked) values (auth.uid(), other) on conflict do nothing;
end $$;

-- friends with names, plus pending requests both ways
create or replace function public.my_friends() returns table (user_id uuid, display_name text, status text, incoming boolean, since timestamptz)
language sql stable security definer set search_path = public as $$
  select case when f.requester = auth.uid() then f.addressee else f.requester end,
         p.display_name, f.status, f.addressee = auth.uid(), f.created_at
  from friendships f
  join profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where f.requester = auth.uid() or f.addressee = auth.uid()
  order by f.status desc, p.display_name;
$$;

grant execute on function public.send_friend_request(text), public.respond_friend_request(uuid, boolean),
  public.block_user(uuid), public.my_friends() to authenticated;

-- ───────── invites: "dinner + bowling Fri 7pm — you in?" ─────────
create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id) on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 120),
  kind text not null default 'custom' check (kind in ('plan','place','event','custom')),
  payload jsonb not null default '{}',
  starts_at timestamptz,
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open','locked','cancelled')),
  created_at timestamptz not null default now()
);
create table if not exists public.invite_members (
  invite_id uuid not null references public.invites (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'invited' check (status in ('invited','in','out','swap')),
  note text check (char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  primary key (invite_id, user_id)
);
alter table public.invites enable row level security;
alter table public.invite_members enable row level security;

create or replace function public.in_invite(inv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from invites where id = inv and created_by = auth.uid())
      or exists (select 1 from invite_members where invite_id = inv and user_id = auth.uid());
$$;

drop policy if exists "invites read" on public.invites;
create policy "invites read" on public.invites for select to authenticated using (public.in_invite(id));
drop policy if exists "invites owner update" on public.invites;
create policy "invites owner update" on public.invites for update to authenticated using (created_by = auth.uid());
drop policy if exists "invites owner delete" on public.invites;
create policy "invites owner delete" on public.invites for delete to authenticated using (created_by = auth.uid());
drop policy if exists "invite members read" on public.invite_members;
create policy "invite members read" on public.invite_members for select to authenticated using (public.in_invite(invite_id));

create or replace function public.create_invite(ttl text, what text, body jsonb, starts timestamptz, msg text, friend_ids uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare inv uuid; f uuid;
begin
  if coalesce(array_length(friend_ids, 1), 0) = 0 then raise exception 'Pick at least one friend'; end if;
  if array_length(friend_ids, 1) > 30 then raise exception 'Up to 30 people per invite'; end if;
  insert into invites (title, kind, payload, starts_at, note) values (ttl, what, coalesce(body, '{}'), starts, nullif(trim(msg), '')) returning id into inv;
  foreach f in array friend_ids loop
    if are_friends(auth.uid(), f) and not is_blocked(auth.uid(), f) then
      insert into invite_members (invite_id, user_id) values (inv, f) on conflict do nothing;
      perform notify(f, 'invite', my_name() || ' invited you: ' || ttl, coalesce(nullif(trim(msg), ''), 'You in?'), jsonb_build_object('url', '/invite/' || inv));
    end if;
  end loop;
  if not exists (select 1 from invite_members where invite_id = inv) then raise exception 'You can only invite friends'; end if;
  return inv;
end $$;

create or replace function public.rsvp(inv uuid, answer text, msg text default null) returns void
language plpgsql security definer set search_path = public as $$
declare owner uuid; ttl text; word text;
begin
  if answer not in ('in','out','swap') then raise exception 'Bad answer'; end if;
  update invite_members set status = answer, note = nullif(trim(msg), ''), updated_at = now()
  where invite_id = inv and user_id = auth.uid();
  if not found then raise exception 'Not invited'; end if;
  select created_by, title into owner, ttl from invites where id = inv;
  word := case answer when 'in' then ' is in for ' when 'out' then ' can’t make ' else ' wants to swap something in ' end;
  perform notify(owner, 'rsvp', my_name() || word || ttl, coalesce(nullif(trim(msg), ''), ''), jsonb_build_object('url', '/invite/' || inv));
end $$;

-- owner locks it in, changes the plan, or cancels; everyone hears about it
create or replace function public.update_invite(inv uuid, new_status text, body jsonb default null, starts timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
declare ttl text; m record;
begin
  update invites set status = coalesce(new_status, status), payload = coalesce(body, payload), starts_at = coalesce(starts, starts_at)
  where id = inv and created_by = auth.uid() returning title into ttl;
  if ttl is null then raise exception 'Only the person who sent it can change it'; end if;
  for m in select user_id from invite_members where invite_id = inv and status <> 'out' loop
    perform notify(m.user_id, 'invite_update',
      case new_status when 'locked' then 'It’s on: ' || ttl when 'cancelled' then 'Cancelled: ' || ttl else 'Plan changed: ' || ttl end,
      '', jsonb_build_object('url', '/invite/' || inv));
  end loop;
  -- an updated plan asks everyone again
  if body is not null then update invite_members set status = 'invited' where invite_id = inv and status = 'swap'; end if;
end $$;

grant execute on function public.create_invite(text, text, jsonb, timestamptz, text, uuid[]), public.rsvp(uuid, text, text),
  public.update_invite(uuid, text, jsonb, timestamptz) to authenticated;

-- group activity also lands in the inbox
create or replace function public.notify_group_session() returns trigger
language plpgsql security definer set search_path = public as $$
declare g text; m record;
begin
  select name into g from groups where id = new.group_id;
  for m in select user_id from group_members where group_id = new.group_id and user_id <> new.created_by loop
    perform notify(m.user_id, 'group',
      case new.kind when 'plan' then my_name() || ' sent ' || g || ' a date plan' else my_name() || ' started a pick in ' || g end,
      'Tap to vote', jsonb_build_object('url', '/group/' || new.group_id));
  end loop;
  return new;
end $$;
drop trigger if exists group_session_notify on public.group_sessions;
create trigger group_session_notify after insert on public.group_sessions for each row execute function public.notify_group_session();

-- ───────── phone push (Expo push service) ─────────
create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  platform text,
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
drop policy if exists "push tokens own" on public.push_tokens;
create policy "push tokens own" on public.push_tokens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create extension if not exists pg_net;

create or replace function public.push_notification() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare msgs jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', token, 'title', new.title, 'body', new.body, 'data', new.data, 'sound', 'default', 'channelId', 'social'))
  into msgs from push_tokens where user_id = new.user_id;
  if msgs is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := msgs,
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb);
  end if;
  return new;
end $$;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications for each row execute function public.push_notification();

do $$ begin
  alter publication supabase_realtime add table public.notifications, public.invite_members, public.friendships;
exception when duplicate_object then null; end $$;

-- friend codes stay private: other people can read names, not codes
revoke select on public.profiles from anon, authenticated;
grant select (id, display_name, dietary, liked_cuisines, liked_activities, onboarded, created_at) on public.profiles to authenticated;
create or replace function public.my_friend_code() returns text language sql stable security definer set search_path = public as $$
  select friend_code from profiles where id = auth.uid();
$$;
grant execute on function public.my_friend_code() to authenticated;
