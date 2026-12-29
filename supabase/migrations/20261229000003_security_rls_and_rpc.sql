-- ============================================================================
-- Migration: Security Hardening (RLS Performance, Strict Invite Auth, Safe Profile Lookup)
-- ============================================================================

-- 1. Pin search_path on functions (resolves Supabase mutable search_path advisor)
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

-- 2. Safe RPC for exact friend_code lookup (prevents full table enumeration of profiles)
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

-- 3. Tighten profiles SELECT policy: only own profile, friends/requests, or recent_players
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

-- 4. Optimize RLS policies with (select auth.uid()) initPlan caching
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

drop policy if exists "room_invites_select_own" on public.room_invites;
create policy "room_invites_select_own"
  on public.room_invites for select
  to authenticated
  using ((select auth.uid()) = sender_id or (select auth.uid()) = receiver_id);

-- 5. Restrict room_invites INSERT to accepted friends or recent_players only (and not blocked)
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
