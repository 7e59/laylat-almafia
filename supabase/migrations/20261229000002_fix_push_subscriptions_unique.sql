-- Fix PostgREST upsert ON CONFLICT (user_id, fcm_token) and (user_id, endpoint):
-- Partial unique indexes (WHERE ... IS NOT NULL) are rejected by Postgres with 42P10
-- when PostgREST issues ON CONFLICT (user_id, fcm_token) without a WHERE predicate.
-- Standard UNIQUE constraints allow multiple NULLs in PostgreSQL and work natively with upsert.

drop index if exists public.idx_push_sub_user_endpoint;
drop index if exists public.idx_push_sub_user_fcm;

alter table public.push_subscriptions
  drop constraint if exists push_subscriptions_user_endpoint_key,
  drop constraint if exists push_subscriptions_user_fcm_key;

alter table public.push_subscriptions
  add constraint push_subscriptions_user_endpoint_key unique (user_id, endpoint),
  add constraint push_subscriptions_user_fcm_key unique (user_id, fcm_token);
