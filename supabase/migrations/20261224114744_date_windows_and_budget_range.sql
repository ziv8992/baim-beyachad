-- Constraints form v2: several date windows per member, and a budget range
-- (min and max per person). members is empty at this point.

-- ============ members: budget range, dates move to member_windows ============

drop trigger if exists members_set_filled_at on public.members;
drop function if exists private.set_member_filled_at();

alter table public.members drop constraint members_return_after_depart;
alter table public.members drop constraint members_filled_together;
alter table public.members drop column available_from;
alter table public.members drop column available_to;
alter table public.members drop column max_budget;

alter table public.members add column budget_min numeric(10,2) check (budget_min > 0);
alter table public.members add column budget_max numeric(10,2) check (budget_max > 0);
alter table public.members add constraint members_budget_range check (budget_min <= budget_max);
-- Budget and filled_at are set together (by save_my_constraints), or not at all yet.
alter table public.members add constraint members_filled_together check (
  (budget_min is null and budget_max is null and filled_at is null)
  or (budget_min is not null and budget_max is not null and filled_at is not null)
);

-- Dates and budget change only through save_my_constraints. "I'm in" stays a direct update.
revoke update on public.members from anon, authenticated;
grant update (is_in) on public.members to authenticated;

-- ============ member_windows ============

create table public.member_windows (
  id         uuid primary key default gen_random_uuid(),
  member_id  uuid not null references public.members (id) on delete cascade,
  start_date date not null,
  end_date   date not null,
  created_at timestamptz not null default now(),
  constraint member_windows_end_after_start check (end_date > start_date)
);
create index member_windows_member_id_idx on public.member_windows (member_id);

alter table public.member_windows enable row level security;

-- Same readers as members: the trip's members and its organizer.
create or replace function private.can_see_member(p_member_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.members m
    join public.members me on me.trip_id = m.trip_id and me.user_id = (select auth.uid())
    where m.id = p_member_id
  );
$$;
revoke all on function private.can_see_member(uuid) from public, anon;
grant execute on function private.can_see_member(uuid) to authenticated;

create policy "member_windows: trip members read"
  on public.member_windows for select
  to authenticated
  using ((select private.can_see_member(member_id)));

-- No insert/update/delete policies: writes go through save_my_constraints.

-- ============ Save the constraints form ============

-- Replaces the caller's windows for this trip and sets the budget range, all or nothing.
-- p_windows: [{"start": "2027-05-01", "end": "2027-05-08"}, ...]
create or replace function public.save_my_constraints(
  p_trip_id uuid,
  p_windows jsonb,
  p_budget_min numeric,
  p_budget_max numeric
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_member_id uuid;
  v_count int;
begin
  select id into v_member_id
  from public.members
  where trip_id = p_trip_id and user_id = (select auth.uid());
  if v_member_id is null then
    raise exception 'not a member of this trip';
  end if;

  if jsonb_typeof(p_windows) <> 'array' then
    raise exception 'windows must be a list';
  end if;
  v_count := jsonb_array_length(p_windows);
  if v_count < 1 then
    raise exception 'at least one date window is required';
  end if;
  if v_count > 10 then
    raise exception 'at most 10 date windows';
  end if;

  delete from public.member_windows where member_id = v_member_id;
  -- Bad dates (or end not after start) fail here and roll everything back.
  insert into public.member_windows (member_id, start_date, end_date)
  select v_member_id, (w ->> 'start')::date, (w ->> 'end')::date
  from jsonb_array_elements(p_windows) as w;

  update public.members
  set budget_min = p_budget_min,
      budget_max = p_budget_max,
      filled_at = now()
  where id = v_member_id;
end;
$$;

revoke all on function public.save_my_constraints(uuid, jsonb, numeric, numeric) from public, anon;
grant execute on function public.save_my_constraints(uuid, jsonb, numeric, numeric) to authenticated;
