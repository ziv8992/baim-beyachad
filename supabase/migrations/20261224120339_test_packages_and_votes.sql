-- Stage 4: test packages flag, and "I'm in" per suggestion (votes).

-- ============ packages.is_test ============

-- Test packages are placeholders until stage 5 fills real ones from Ignav/SerpApi.
-- Their price is never shown as a real price, and stage 5 deletes them all.
alter table public.packages add column is_test boolean not null default false;

-- ============ members.is_in -> votes ============

-- "I'm in" is now per suggestion (package), not one flag for the whole trip.
revoke update on public.members from anon, authenticated;
alter table public.members drop column is_in;

create table public.votes (
  trip_id    uuid   not null references public.trips (id) on delete cascade,
  package_id bigint not null references public.packages (id) on delete cascade,
  user_id    uuid   not null references public.profiles (id) on delete cascade,
  -- Toggling keeps the row and flips is_in, so Realtime only sends inserts and
  -- updates (which respect RLS and the trip filter), never deletes.
  is_in      boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (trip_id, package_id, user_id)
);
create index votes_package_id_idx on public.votes (package_id);
create index votes_user_id_idx on public.votes (user_id);

alter table public.votes enable row level security;

create policy "votes: trip members read"
  on public.votes for select
  to authenticated
  using ((select private.is_trip_member(trip_id)));

-- No insert/update/delete policies: writes go through set_my_vote.

-- Sets the caller's "I'm in" for one package in one trip.
create or replace function public.set_my_vote(p_trip_id uuid, p_package_id bigint, p_is_in boolean)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not exists (select 1 from public.members where trip_id = p_trip_id and user_id = v_uid) then
    raise exception 'not a member of this trip';
  end if;
  insert into public.votes (trip_id, package_id, user_id, is_in)
  values (p_trip_id, p_package_id, v_uid, p_is_in)
  on conflict (trip_id, package_id, user_id)
  do update set is_in = excluded.is_in, updated_at = now();
end;
$$;

revoke all on function public.set_my_vote(uuid, bigint, boolean) from public, anon;
grant execute on function public.set_my_vote(uuid, bigint, boolean) to authenticated;

alter publication supabase_realtime add table public.votes;
