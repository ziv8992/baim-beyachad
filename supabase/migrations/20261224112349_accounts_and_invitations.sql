-- Stage 3: every user has an account. Profiles, invitations by username,
-- members tied to a registered user. Removes the anonymous invite-link flow.

-- ============ Remove the invite-link flow ============

drop function if exists public.join_trip(uuid, text, date, date, numeric);
drop function if exists public.get_trip_by_token(uuid);

-- members is rebuilt below (it is empty: no real data yet).
drop table if exists public.members;

alter table public.trips drop column if exists organizer_name;
alter table public.trips drop column if exists share_token;

-- ============ profiles ============

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (length(trim(display_name)) between 1 and 40),
  created_at   timestamptz not null default now()
);

-- Profile is created with the account, from the sign-up form's metadata.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    coalesce(lower(new.raw_user_meta_data ->> 'username'),
             'user_' || substr(replace(new.id::text, '-', ''), 1, 8)),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
             split_part(new.email, '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Accounts that already exist (test accounts) get a profile too.
insert into public.profiles (id, username, display_name)
select id,
       'user_' || substr(replace(id::text, '-', ''), 1, 8),
       coalesce(nullif(trim(raw_user_meta_data ->> 'full_name'), ''), split_part(email, '@', 1))
from auth.users
on conflict (id) do nothing;

-- Sign-up form checks the username before creating the account.
create or replace function public.username_available(p_username text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select not exists (select 1 from public.profiles where username = lower(trim(p_username)));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- trips.organizer_id now points at profiles (to show the organizer's name).
alter table public.trips drop constraint trips_organizer_id_fkey;
alter table public.trips add constraint trips_organizer_id_fkey
  foreign key (organizer_id) references public.profiles (id) on delete cascade;

-- ============ members ============

create table public.members (
  id             uuid primary key default gen_random_uuid(),
  trip_id        uuid not null references public.trips (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  available_from date,
  available_to   date,
  max_budget     numeric(10,2) check (max_budget > 0),
  is_in          boolean not null default false,
  filled_at      timestamptz,
  created_at     timestamptz not null default now(),
  constraint members_one_row_per_user unique (trip_id, user_id),
  constraint members_return_after_depart check (available_to > available_from),
  -- Constraints are filled all together, or not at all yet.
  constraint members_filled_together check (
    (available_from is null and available_to is null and max_budget is null and filled_at is null)
    or (available_from is not null and available_to is not null and max_budget is not null and filled_at is not null)
  )
);
create index members_trip_id_idx on public.members (trip_id);
create index members_user_id_idx on public.members (user_id);

-- filled_at is set by the database when the member fills the form.
create or replace function private.set_member_filled_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.available_from is not null and new.available_to is not null and new.max_budget is not null then
    new.filled_at := now();
  else
    new.filled_at := null;
  end if;
  return new;
end;
$$;

create trigger members_set_filled_at
  before insert or update of available_from, available_to, max_budget on public.members
  for each row execute function private.set_member_filled_at();

-- The organizer is a member of the trip she opens.
create or replace function private.add_organizer_as_member()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.members (trip_id, user_id) values (new.id, new.organizer_id);
  return new;
end;
$$;

create trigger trips_add_organizer_as_member
  after insert on public.trips
  for each row execute function private.add_organizer_as_member();

-- ============ invitations ============

create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references public.trips (id) on delete cascade,
  invited_by   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  invited_user uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending', 'joined', 'declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  constraint invitations_one_per_user unique (trip_id, invited_user)
);
create index invitations_trip_id_idx on public.invitations (trip_id);
create index invitations_invited_user_idx on public.invitations (invited_user);
create index invitations_invited_by_idx on public.invitations (invited_by);

-- ============ Helper functions ============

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

create or replace function private.has_pending_invitation(p_trip_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.invitations
    where trip_id = p_trip_id and invited_user = (select auth.uid()) and status = 'pending'
  );
$$;

revoke all on function private.has_pending_invitation(uuid) from public, anon;
grant execute on function private.is_trip_member(uuid) to authenticated;
grant execute on function private.has_pending_invitation(uuid) to authenticated;

-- ============ RLS ============

alter table public.profiles enable row level security;
alter table public.members enable row level security;
alter table public.invitations enable row level security;

-- profiles: signed-in users can look up username + display name (to invite).
create policy "profiles: signed-in users read"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles: user updates own"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke update on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;

-- trips
drop policy "trips: organizer creates own trip" on public.trips;
drop policy "trips: organizer or member reads" on public.trips;
drop function private.is_email_user();

create policy "trips: user creates own trip"
  on public.trips for insert
  to authenticated
  with check (organizer_id = (select auth.uid()));

create policy "trips: members and invited users read"
  on public.trips for select
  to authenticated
  using (
    organizer_id = (select auth.uid())
    or (select private.is_trip_member(id))
    or (select private.has_pending_invitation(id))
  );

-- members (rows are added only by the organizer trigger and respond_to_invitation)
create policy "members: trip members read"
  on public.members for select
  to authenticated
  using ((select private.is_trip_member(trip_id)) or (select private.is_trip_organizer(trip_id)));

create policy "members: member updates own constraints"
  on public.members for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "members: organizer removes a member"
  on public.members for delete
  to authenticated
  using ((select private.is_trip_organizer(trip_id)) and user_id <> (select auth.uid()));

revoke update on public.members from anon, authenticated;
grant update (available_from, available_to, max_budget, is_in) on public.members to authenticated;

-- invitations
create policy "invitations: invited user and organizer read"
  on public.invitations for select
  to authenticated
  using (invited_user = (select auth.uid()) or (select private.is_trip_organizer(trip_id)));

create policy "invitations: organizer invites"
  on public.invitations for insert
  to authenticated
  with check (
    (select private.is_trip_organizer(trip_id))
    and invited_by = (select auth.uid())
    and status = 'pending'
    and invited_user <> (select auth.uid())
    and not exists (
      select 1 from public.members m
      where m.trip_id = invitations.trip_id and m.user_id = invitations.invited_user
    )
  );

create policy "invitations: organizer cancels"
  on public.invitations for delete
  to authenticated
  using ((select private.is_trip_organizer(trip_id)));

-- No update policy: answering goes through respond_to_invitation.
revoke update on public.invitations from anon, authenticated;

-- ============ Answer an invitation ============

create or replace function public.respond_to_invitation(p_invitation_id uuid, p_accept boolean)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_trip_id uuid;
begin
  select trip_id into v_trip_id
  from public.invitations
  where id = p_invitation_id
    and invited_user = (select auth.uid())
    and status = 'pending'
  for update;

  if v_trip_id is null then
    raise exception 'invitation not found';
  end if;

  update public.invitations
  set status = case when p_accept then 'joined' else 'declined' end,
      responded_at = now()
  where id = p_invitation_id;

  if p_accept then
    insert into public.members (trip_id, user_id)
    values (v_trip_id, (select auth.uid()))
    on conflict (trip_id, user_id) do nothing;
  end if;

  return v_trip_id;
end;
$$;

revoke all on function public.respond_to_invitation(uuid, boolean) from public, anon;
grant execute on function public.respond_to_invitation(uuid, boolean) to authenticated;

-- ============ Realtime (trip page: "4 of 6 filled") ============

alter publication supabase_realtime add table public.members, public.invitations;
