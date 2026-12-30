-- Eeny Meeny (formerly Restaurant Picker): initial schema
-- Run with: supabase db push   (or paste into the Supabase SQL editor)

-- ───────────────────────── profiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  dietary text[] not null default '{}',          -- default dietary filters, e.g. {vegetarian,gluten_free}
  created_at timestamptz not null default now()
);

-- auto-create a profile row for every new user
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, split_part(coalesce(new.email, ''), '@', 1));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── visits / favorites ─────────────────────────
create table public.visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  place_id text not null,                         -- Google place id
  name text not null,
  cuisine text,                                   -- Google primaryType, e.g. mexican_restaurant
  types text[] not null default '{}',
  price_level smallint,                           -- 0-4, null = unknown
  lat double precision,
  lng double precision,
  address text,
  rating smallint check (rating between 1 and 5), -- my rating for this visit
  note text,
  visited_at timestamptz not null default now()
);
create index visits_user_place on public.visits (user_id, place_id);

create table public.favorites (
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  place_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, place_id)
);

-- ───────────────────────── community tags (DoorDash, dietary) ─────────────────────────
-- Google has no "on DoorDash" or vegan/gluten-free data, so users vote on them.
create table public.place_tags (
  place_id text not null,
  tag text not null check (tag in ('doordash','vegan','gluten_free','halal','kosher','dairy_free','nut_free')),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  value boolean not null,
  updated_at timestamptz not null default now(),
  primary key (place_id, tag, user_id)
);

create view public.place_tag_summary with (security_invoker = true) as
  select place_id, tag,
         count(*) filter (where value)     as yes,
         count(*) filter (where not value) as no
  from public.place_tags
  group by place_id, tag;

-- ───────────────────────── groups ─────────────────────────
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_by uuid not null references auth.users (id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade default auth.uid(),
  status text not null default 'voting' check (status in ('voting','decided')),
  candidates jsonb not null default '[]',         -- array of Restaurant objects
  winner jsonb,
  created_at timestamptz not null default now()
);

create table public.group_votes (
  session_id uuid not null references public.group_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  place_id text not null,
  vote smallint not null check (vote in (-1, 1)),
  primary key (session_id, user_id, place_id)
);

-- helper used by RLS (security definer avoids recursive policy checks)
create function public.is_group_member(g uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid());
$$;

-- creator becomes a member automatically
create function public.add_creator_as_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into group_members (group_id, user_id) values (new.id, new.created_by);
  return new;
end $$;

create trigger on_group_created
  after insert on public.groups
  for each row execute function public.add_creator_as_member();

-- join by invite code (the code itself is the authorization)
create function public.join_group(code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  select id into g from groups where invite_code = upper(trim(code));
  if g is null then raise exception 'No group with that code'; end if;
  insert into group_members (group_id, user_id) values (g, auth.uid()) on conflict do nothing;
  return g;
end $$;

-- ───────────────────────── row level security ─────────────────────────
alter table public.profiles       enable row level security;
alter table public.visits         enable row level security;
alter table public.favorites      enable row level security;
alter table public.place_tags     enable row level security;
alter table public.groups         enable row level security;
alter table public.group_members  enable row level security;
alter table public.group_sessions enable row level security;
alter table public.group_votes    enable row level security;

-- profiles: anyone signed in can read names (for group member lists); edit only your own
create policy "profiles read"   on public.profiles for select to authenticated using (true);
create policy "profiles update" on public.profiles for update to authenticated using (id = auth.uid());

-- visits & favorites: private to the owner
create policy "visits own"    on public.visits    for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "favorites own" on public.favorites for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- tags: everyone reads, you write your own votes
create policy "tags read"  on public.place_tags for select to authenticated using (true);
create policy "tags write" on public.place_tags for all    to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- groups
create policy "groups read"   on public.groups for select to authenticated using (public.is_group_member(id));
create policy "groups insert" on public.groups for insert to authenticated with check (created_by = auth.uid());
create policy "groups update" on public.groups for update to authenticated using (created_by = auth.uid());
create policy "groups delete" on public.groups for delete to authenticated using (created_by = auth.uid());

create policy "members read"  on public.group_members for select to authenticated using (public.is_group_member(group_id));
create policy "members leave" on public.group_members for delete to authenticated using (user_id = auth.uid());

create policy "sessions read"   on public.group_sessions for select to authenticated using (public.is_group_member(group_id));
create policy "sessions insert" on public.group_sessions for insert to authenticated with check (public.is_group_member(group_id) and created_by = auth.uid());
create policy "sessions update" on public.group_sessions for update to authenticated using (public.is_group_member(group_id));

create policy "votes read" on public.group_votes for select to authenticated
  using (exists (select 1 from group_sessions s where s.id = session_id and public.is_group_member(s.group_id)));
create policy "votes write" on public.group_votes for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from group_sessions s where s.id = session_id and public.is_group_member(s.group_id)));

-- ───────────────────────── realtime ─────────────────────────
alter publication supabase_realtime add table public.group_sessions, public.group_votes, public.group_members;
