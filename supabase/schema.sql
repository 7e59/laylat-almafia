-- ============================================================================
-- ليلة المافيا (Laylat Al-Mafia) — Online Friends, Invites & Push Schema
-- 100% Free-Tier Compatible Supabase PostgreSQL Schema with Strict RLS
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper: Generate unique friend code like "MAF-7K4P"
-- ----------------------------------------------------------------------------
create or replace function public.generate_friend_code()
returns text
language plpgsql
set search_path = public
as $$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text;
  i int;
begin
  loop
    code := 'MAF-';
    for i in 1..4 loop
      code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
    end loop;
    if not exists (select 1 from public.profiles where friend_code = code) then
      return code;
    end if;
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. profiles (linked 1:1 to auth.users, anonymous auth supported)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'لاعب',
  friend_code text not null unique default public.generate_friend_code(),
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_friend_code on public.profiles (upper(friend_code));

-- Auto-create profile when a new anonymous user signs in
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'لاعب')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 2. friendships (prevents duplicate pairs & self-friending)
-- ----------------------------------------------------------------------------
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  constraint friendships_no_self check (user_id <> friend_id)
);

-- Unordered unique pair index so (A,B) and (B,A) cannot both exist
create unique index if not exists idx_friendships_unique_pair
  on public.friendships (least(user_id, friend_id), greatest(user_id, friend_id));

create index if not exists idx_friendships_user on public.friendships (user_id);
create index if not exists idx_friendships_friend on public.friendships (friend_id);

-- ----------------------------------------------------------------------------
-- 3. recent_players (auto-updated after playing together in a Room)
-- ----------------------------------------------------------------------------
create table if not exists public.recent_players (
  user_id uuid not null references public.profiles(id) on delete cascade,
  peer_profile_id uuid not null references public.profiles(id) on delete cascade,
  last_played_at timestamptz not null default now(),
  primary key (user_id, peer_profile_id),
  constraint recent_players_no_self check (user_id <> peer_profile_id)
);

create index if not exists idx_recent_players_recent
  on public.recent_players (user_id, last_played_at desc);

-- ----------------------------------------------------------------------------
-- 4. push_subscriptions (Web Push VAPID + Android Capacitor FCM)
-- ----------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('web', 'android')),
  endpoint text,
  web_subscription jsonb,
  fcm_token text,
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions
  drop constraint if exists push_subscriptions_user_endpoint_key,
  drop constraint if exists push_subscriptions_user_fcm_key;

alter table public.push_subscriptions
  add constraint push_subscriptions_user_endpoint_key unique (user_id, endpoint),
  add constraint push_subscriptions_user_fcm_key unique (user_id, fcm_token);

create index if not exists idx_push_sub_user on public.push_subscriptions (user_id);

-- ----------------------------------------------------------------------------
-- 5. room_invites (expires in 15 min + 30-second anti-spam rate limit)
-- ----------------------------------------------------------------------------
create table if not exists public.room_invites (
  id uuid primary key default gen_random_uuid(),
  room_code text not null check (room_code ~ '^[0-9]{4}$'),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'expired')),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  created_at timestamptz not null default now(),
  constraint room_invites_no_self check (sender_id <> receiver_id)
);

create index if not exists idx_room_invites_receiver
  on public.room_invites (receiver_id, status, expires_at desc);

create index if not exists idx_room_invites_rate_limit
  on public.room_invites (sender_id, receiver_id, created_at desc);

-- Rate limit trigger: max 1 invite per 30 seconds per (sender, receiver) pair
create or replace function public.enforce_room_invite_rate_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1
    from public.room_invites
    where sender_id = new.sender_id
      and receiver_id = new.receiver_id
      and created_at > now() - interval '30 seconds'
  ) then
    raise exception 'RATE_LIMIT: يرجى الانتظار 30 ثانية قبل إرسال دعوة أخرى لهذا اللاعب'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_room_invite_rate_limit on public.room_invites;
create trigger trg_room_invite_rate_limit
  before insert on public.room_invites
  for each row execute function public.enforce_room_invite_rate_limit();

-- ============================================================================
-- Row Level Security (RLS) — Strict Per-User Isolation
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.recent_players enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.room_invites enable row level security;

-- Safe RPC for exact friend_code lookup (prevents full table enumeration of profiles)
create or replace function public.lookup_profile_by_friend_code(p_code text)
returns table (
  id uuid,
  display_name text,
  friend_code text
)
language sql
security definer
set search_path = public
as $$
  select p.id, p.display_name, p.friend_code
  from public.profiles p
  where upper(p.friend_code) = upper(trim(p_code))
  limit 1;
$$;

revoke all on function public.lookup_profile_by_friend_code(text) from public;
grant execute on function public.lookup_profile_by_friend_code(text) to authenticated;

-- profiles: only own profile, friends/requests, or recent_players
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (
    (select auth.uid()) = id
    or exists (
      select 1 from public.friendships f
      where (f.user_id = (select auth.uid()) and f.friend_id = profiles.id)
         or (f.friend_id = (select auth.uid()) and f.user_id = profiles.id)
    )
    or exists (
      select 1 from public.recent_players rp
      where rp.user_id = (select auth.uid())
        and rp.peer_profile_id = profiles.id
    )
  );

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- friendships: users can only see/manage friendships where they are user_id or friend_id
drop policy if exists "friendships_select_own" on public.friendships;
create policy "friendships_select_own"
  on public.friendships for select
  to authenticated
  using ((select auth.uid()) = user_id or (select auth.uid()) = friend_id);

drop policy if exists "friendships_insert_own" on public.friendships;
create policy "friendships_insert_own"
  on public.friendships for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "friendships_update_participant" on public.friendships;
create policy "friendships_update_participant"
  on public.friendships for update
  to authenticated
  using ((select auth.uid()) = user_id or (select auth.uid()) = friend_id)
  with check ((select auth.uid()) = user_id or (select auth.uid()) = friend_id);

drop policy if exists "friendships_delete_participant" on public.friendships;
create policy "friendships_delete_participant"
  on public.friendships for delete
  to authenticated
  using ((select auth.uid()) = user_id or (select auth.uid()) = friend_id);

-- recent_players: strictly scoped to auth.uid() = user_id
drop policy if exists "recent_players_select_own" on public.recent_players;
create policy "recent_players_select_own"
  on public.recent_players for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "recent_players_insert_own" on public.recent_players;
create policy "recent_players_insert_own"
  on public.recent_players for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "recent_players_update_own" on public.recent_players;
create policy "recent_players_update_own"
  on public.recent_players for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "recent_players_delete_own" on public.recent_players;
create policy "recent_players_delete_own"
  on public.recent_players for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- push_subscriptions: strictly own devices only
drop policy if exists "push_sub_select_own" on public.push_subscriptions;
create policy "push_sub_select_own"
  on public.push_subscriptions for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "push_sub_insert_own" on public.push_subscriptions;
create policy "push_sub_insert_own"
  on public.push_subscriptions for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_sub_update_own" on public.push_subscriptions;
create policy "push_sub_update_own"
  on public.push_subscriptions for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "push_sub_delete_own" on public.push_subscriptions;
create policy "push_sub_delete_own"
  on public.push_subscriptions for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- room_invites: sender can insert (only accepted friends or recent_players) / view sent, receiver can view/update status
drop policy if exists "room_invites_select_own" on public.room_invites;
create policy "room_invites_select_own"
  on public.room_invites for select
  to authenticated
  using ((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id);

drop policy if exists "room_invites_insert_sender" on public.room_invites;
create policy "room_invites_insert_sender"
  on public.room_invites for insert
  to authenticated
  with check (
    (select auth.uid()) = sender_id
    and not exists (
      select 1 from public.friendships f
      where f.status = 'blocked'
        and ((f.user_id = receiver_id and f.friend_id = sender_id)
          or (f.user_id = sender_id and f.friend_id = receiver_id))
    )
    and (
      exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and ((f.user_id = sender_id and f.friend_id = receiver_id)
            or (f.user_id = receiver_id and f.friend_id = sender_id))
      )
      or exists (
        select 1 from public.recent_players rp
        where rp.user_id = sender_id
          and rp.peer_profile_id = receiver_id
      )
    )
  );

drop policy if exists "room_invites_update_receiver" on public.room_invites;
create policy "room_invites_update_receiver"
  on public.room_invites for update
  to authenticated
  using ((select auth.uid()) = receiver_id or (select auth.uid()) = sender_id)
  with check ((select auth.uid()) = receiver_id or (select auth.uid()) = sender_id);

-- ============================================================================
-- Enable Supabase Realtime on room_invites and friendships
-- ============================================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'room_invites'
  ) then
    alter publication supabase_realtime add table public.room_invites;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'friendships'
  ) then
    alter publication supabase_realtime add table public.friendships;
  end if;
end $$;
