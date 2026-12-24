-- Stage 2: the four tables, RLS, and the invite-link functions.
-- Prices and budgets are in ILS, per person, for the whole trip.

-- ============ Tables ============

create table public.packages (
  id               bigint generated always as identity primary key,
  destination      text not null check (length(trim(destination)) > 0),
  country          text not null check (length(trim(country)) > 0),
  depart_date      date not null,
  return_date      date not null,
  flight_price     numeric(10,2) not null check (flight_price > 0),
  hotel_price      numeric(10,2) not null check (hotel_price > 0),
  price_checked_at date not null,
  created_at       timestamptz not null default now(),
  constraint packages_return_after_depart check (return_date > depart_date),
  constraint packages_unique_trip unique (destination, depart_date, return_date)
);

create table public.trips (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(trim(name)) > 0),
  initial_idea   text,
  organizer_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  organizer_name text not null check (length(trim(organizer_name)) > 0),
  status         text not null default 'collecting'
                 check (status in ('collecting', 'deciding', 'decided')),
  share_token    uuid not null unique default gen_random_uuid(),
  created_at     timestamptz not null default now()
);

create table public.members (
  id             uuid primary key default gen_random_uuid(),
  trip_id        uuid not null references public.trips (id) on delete cascade,
  user_id        uuid references auth.users (id) on delete set null,
  name           text not null check (length(trim(name)) > 0),
  available_from date not null,
  available_to   date not null,
  max_budget     numeric(10,2) not null check (max_budget > 0),
  is_in          boolean not null default false,
  filled_by      text not null check (filled_by in ('self', 'organizer')),
  created_at     timestamptz not null default now(),
  constraint members_dates_order check (available_to >= available_from),
  -- A signed-in visitor joins each trip once.
  constraint members_one_row_per_user unique (trip_id, user_id)
);

create table public.recommendations (
  id                    uuid primary key default gen_random_uuid(),
  trip_id               uuid not null references public.trips (id) on delete cascade,
  package_id            bigint not null references public.packages (id) on delete cascade,
  matching_count        integer not null check (matching_count >= 0),
  explanation           text,
  clicked               boolean not null default false,
  live_price            numeric(10,2) check (live_price > 0),
  live_price_checked_at timestamptz,
  created_at            timestamptz not null default now()
);

create index trips_organizer_id_idx on public.trips (organizer_id);
create index members_trip_id_idx on public.members (trip_id);
create index members_user_id_idx on public.members (user_id);
create index recommendations_trip_id_idx on public.recommendations (trip_id);
create index recommendations_package_id_idx on public.recommendations (package_id);

-- ============ Helper functions (private schema, not exposed by the API) ============

create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.is_trip_organizer(p_trip_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips
    where id = p_trip_id and organizer_id = (select auth.uid())
  );
$$;

create or replace function private.is_trip_member(p_trip_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members
    where trip_id = p_trip_id and user_id = (select auth.uid())
  );
$$;

-- An organizer signs in with email; a member's anonymous session does not count.
create or replace function private.is_email_user()
returns boolean
language sql stable
set search_path = ''
as $$
  select (select auth.uid()) is not null
     and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false;
$$;

revoke all on function private.is_trip_organizer(uuid) from public, anon;
revoke all on function private.is_trip_member(uuid) from public, anon;
revoke all on function private.is_email_user() from public, anon;
grant execute on function private.is_trip_organizer(uuid) to authenticated;
grant execute on function private.is_trip_member(uuid) to authenticated;
grant execute on function private.is_email_user() to authenticated;

-- ============ RLS ============

alter table public.packages enable row level security;
alter table public.trips enable row level security;
alter table public.members enable row level security;
alter table public.recommendations enable row level security;

-- packages: everyone reads. No write policy: writes happen only from the
-- Supabase dashboard / connection, never from the website.
create policy "packages: anyone can read"
  on public.packages for select
  to anon, authenticated
  using (true);

-- trips
create policy "trips: organizer creates own trip"
  on public.trips for insert
  to authenticated
  with check ((select private.is_email_user()) and organizer_id = (select auth.uid()));

create policy "trips: organizer or member reads"
  on public.trips for select
  to authenticated
  using (organizer_id = (select auth.uid()) or (select private.is_trip_member(id)));

create policy "trips: organizer updates own trip"
  on public.trips for update
  to authenticated
  using (organizer_id = (select auth.uid()))
  with check (organizer_id = (select auth.uid()));

create policy "trips: organizer deletes own trip"
  on public.trips for delete
  to authenticated
  using (organizer_id = (select auth.uid()));

-- members
create policy "members: trip members and organizer read"
  on public.members for select
  to authenticated
  using ((select private.is_trip_member(trip_id)) or (select private.is_trip_organizer(trip_id)));

create policy "members: organizer fills in for a member"
  on public.members for insert
  to authenticated
  with check ((select private.is_trip_organizer(trip_id)) and filled_by = 'organizer' and user_id is null);

create policy "members: member or organizer updates"
  on public.members for update
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_trip_organizer(trip_id)))
  with check (user_id = (select auth.uid()) or (select private.is_trip_organizer(trip_id)));

create policy "members: organizer deletes"
  on public.members for delete
  to authenticated
  using ((select private.is_trip_organizer(trip_id)));

-- Only these member columns can change after insert (not trip, owner or filled_by).
revoke update on public.members from anon, authenticated;
grant update (name, available_from, available_to, max_budget, is_in)
  on public.members to authenticated;

-- recommendations
create policy "recommendations: trip members and organizer read"
  on public.recommendations for select
  to authenticated
  using ((select private.is_trip_member(trip_id)) or (select private.is_trip_organizer(trip_id)));

create policy "recommendations: organizer creates"
  on public.recommendations for insert
  to authenticated
  with check ((select private.is_trip_organizer(trip_id)));

create policy "recommendations: organizer updates"
  on public.recommendations for update
  to authenticated
  using ((select private.is_trip_organizer(trip_id)))
  with check ((select private.is_trip_organizer(trip_id)));

create policy "recommendations: organizer deletes"
  on public.recommendations for delete
  to authenticated
  using ((select private.is_trip_organizer(trip_id)));

-- ============ Invite link ============

-- The invite screen: "X invited you to Y". Needs the secret token from the link.
create or replace function public.get_trip_by_token(p_share_token uuid)
returns table (trip_id uuid, trip_name text, organizer_name text, status text)
language sql stable security definer
set search_path = ''
as $$
  select id, name, organizer_name, status
  from public.trips
  where share_token = p_share_token;
$$;

-- A member (anonymous session) joins with the token from the link.
create or replace function public.join_trip(
  p_share_token uuid,
  p_name text,
  p_available_from date,
  p_available_to date,
  p_max_budget numeric
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_trip_id uuid;
  v_member_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;

  select id into v_trip_id from public.trips where share_token = p_share_token;
  if v_trip_id is null then
    raise exception 'trip not found';
  end if;

  insert into public.members (trip_id, user_id, name, available_from, available_to, max_budget, filled_by)
  values (v_trip_id, v_uid, p_name, p_available_from, p_available_to, p_max_budget, 'self')
  on conflict (trip_id, user_id) do update
    set name = excluded.name,
        available_from = excluded.available_from,
        available_to = excluded.available_to,
        max_budget = excluded.max_budget
  returning id into v_member_id;

  return v_member_id;
end;
$$;

revoke all on function public.get_trip_by_token(uuid) from public;
revoke all on function public.join_trip(uuid, text, date, date, numeric) from public, anon;
grant execute on function public.get_trip_by_token(uuid) to anon, authenticated;
grant execute on function public.join_trip(uuid, text, date, date, numeric) to authenticated;
