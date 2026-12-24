-- Stage 5: real prices (Ignav + SerpApi), weekly refresh, and the final decision.
-- No service_role: the server writes through functions that check a secret
-- (CRON_SECRET, server only). The database keeps only its SHA-256 hash.

-- ============ The server's secret ============

create table private.server_secrets (
  name       text primary key,
  sha256_hex text not null check (sha256_hex ~ '^[0-9a-f]{64}$')
);
-- The hash is inserted separately (not in this file, not in git).

create or replace function private.check_server_secret(p_secret text)
returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if p_secret is null or not exists (
    select 1 from private.server_secrets
    where name = 'cron'
      and sha256_hex = encode(extensions.digest(p_secret, 'sha256'), 'hex')
  ) then
    raise exception 'not allowed';
  end if;
end;
$$;
revoke all on function private.check_server_secret(text) from public, anon, authenticated;

-- ============ packages: real flight + hotel data ============

alter table public.packages
  add column destination_code text check (destination_code ~ '^[A-Z]{3}$'),
  add column hotel_name   text,
  add column hotel_rating numeric(2,1) check (hotel_rating between 0 and 5),
  add column hotel_token  text,          -- Google Hotels property_token, for the live check
  add column hotel_link   text,
  add column flight_link  text;          -- a search link for the same route and dates (the exact
                                         -- flight is found and linked at decision time)
-- When the price was checked: date and time (was a date only).
alter table public.packages
  alter column price_checked_at type timestamptz using price_checked_at::timestamptz;

-- ============ API usage counter (Ignav has no "requests left" endpoint) ============

create table private.api_usage (
  provider text not null check (provider in ('ignav', 'serpapi')),
  period   text not null,               -- 'total' for Ignav (one-time 1,000), 'YYYY-MM' for SerpApi
  requests integer not null default 0 check (requests >= 0),
  primary key (provider, period)
);

-- ============ trips: the chosen package ============

alter table public.trips
  add column chosen_package_id bigint references public.packages (id) on delete set null,
  add column chosen_at timestamptz;
create index trips_chosen_package_id_idx on public.trips (chosen_package_id);

-- ============ recommendations: the live check of the chosen package ============

alter table public.recommendations
  add column live_flight_price numeric(10,2) check (live_flight_price > 0),
  add column live_hotel_price  numeric(10,2) check (live_hotel_price > 0),
  add column flight_info  jsonb,          -- airline, flight numbers, times (from Ignav)
  add column flight_booking_url text,
  add column hotel_booking_url  text,
  add column check_status text check (check_status in ('ok', 'flight_changed', 'partial', 'failed'));
alter table public.recommendations
  add constraint recommendations_trip_package_unique unique (trip_id, package_id);

-- Writes only through the server (save_live_check). Members keep reading.
drop policy "recommendations: organizer creates" on public.recommendations;
drop policy "recommendations: organizer updates" on public.recommendations;
drop policy "recommendations: organizer deletes" on public.recommendations;
revoke insert, update, delete, truncate on public.recommendations from anon, authenticated;
-- packages: never written from the site.
revoke insert, update, delete, truncate on public.packages from anon, authenticated;

-- ============ Server functions (need CRON_SECRET) ============

-- Insert or update packages. p_rows: [{destination, country, destination_code, depart_date,
-- return_date, flight_price, hotel_price, hotel_name, hotel_rating, hotel_token, hotel_link,
-- flight_link, price_checked_at}]. Same destination + dates = same package (votes are kept).
create or replace function public.server_upsert_packages(p_secret text, p_rows jsonb)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.check_server_secret(p_secret);
  insert into public.packages (destination, country, destination_code, depart_date, return_date,
    flight_price, hotel_price, hotel_name, hotel_rating, hotel_token, hotel_link, flight_link,
    price_checked_at, is_test)
  select r->>'destination', r->>'country', r->>'destination_code', (r->>'depart_date')::date,
    (r->>'return_date')::date, (r->>'flight_price')::numeric, (r->>'hotel_price')::numeric,
    r->>'hotel_name', (r->>'hotel_rating')::numeric, r->>'hotel_token', r->>'hotel_link',
    r->>'flight_link', (r->>'price_checked_at')::timestamptz, false
  from jsonb_array_elements(p_rows) r
  on conflict (destination, depart_date, return_date) do update set
    country = excluded.country, destination_code = excluded.destination_code,
    flight_price = excluded.flight_price, hotel_price = excluded.hotel_price,
    hotel_name = excluded.hotel_name, hotel_rating = excluded.hotel_rating,
    hotel_token = excluded.hotel_token, hotel_link = excluded.hotel_link,
    flight_link = excluded.flight_link, price_checked_at = excluded.price_checked_at,
    is_test = false;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Removes packages that already departed, and the test packages once there are
-- at least 20 real future packages. Returns {past, test}.
create or replace function public.server_cleanup_packages(p_secret text)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_past integer;
  v_test integer := 0;
begin
  perform private.check_server_secret(p_secret);
  delete from public.packages where depart_date < current_date and not is_test
    and id not in (select chosen_package_id from public.trips where chosen_package_id is not null);
  get diagnostics v_past = row_count;
  if (select count(*) from public.packages where not is_test and depart_date >= current_date) >= 20 then
    delete from public.packages where is_test;
    get diagnostics v_test = row_count;
  end if;
  return jsonb_build_object('past', v_past, 'test', v_test);
end;
$$;

-- Adds to the request counter and returns the new total for that period.
create or replace function public.server_count_requests(p_secret text, p_provider text, p_period text, p_add integer)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  perform private.check_server_secret(p_secret);
  insert into private.api_usage (provider, period, requests) values (p_provider, p_period, greatest(p_add, 0))
  on conflict (provider, period) do update set requests = private.api_usage.requests + greatest(p_add, 0)
  returning requests into v_total;
  return v_total;
end;
$$;

-- Saves a live check of a trip's chosen package.
create or replace function public.server_save_live_check(p_secret text, p_trip_id uuid, p_package_id bigint, p_check jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform private.check_server_secret(p_secret);
  insert into public.recommendations (trip_id, package_id, matching_count, live_price, live_flight_price,
    live_hotel_price, live_price_checked_at, flight_info, flight_booking_url, hotel_booking_url, check_status)
  values (p_trip_id, p_package_id, coalesce((p_check->>'matching_count')::int, 0),
    (p_check->>'live_price')::numeric, (p_check->>'live_flight_price')::numeric,
    (p_check->>'live_hotel_price')::numeric, (p_check->>'checked_at')::timestamptz,
    p_check->'flight_info', p_check->>'flight_booking_url', p_check->>'hotel_booking_url', p_check->>'check_status')
  on conflict (trip_id, package_id) do update set
    matching_count = excluded.matching_count, live_price = excluded.live_price,
    live_flight_price = excluded.live_flight_price, live_hotel_price = excluded.live_hotel_price,
    live_price_checked_at = excluded.live_price_checked_at, flight_info = excluded.flight_info,
    flight_booking_url = coalesce(excluded.flight_booking_url, public.recommendations.flight_booking_url),
    hotel_booking_url = excluded.hotel_booking_url, check_status = excluded.check_status;
end;
$$;

revoke all on function public.server_upsert_packages(text, jsonb) from public;
revoke all on function public.server_cleanup_packages(text) from public;
revoke all on function public.server_count_requests(text, text, text, integer) from public;
revoke all on function public.server_save_live_check(text, uuid, bigint, jsonb) from public;
-- Callable with the anon key, but useless without the secret.
grant execute on function public.server_upsert_packages(text, jsonb) to anon, authenticated;
grant execute on function public.server_cleanup_packages(text) to anon, authenticated;
grant execute on function public.server_count_requests(text, text, text, integer) to anon, authenticated;
grant execute on function public.server_save_live_check(text, uuid, bigint, jsonb) to anon, authenticated;

-- ============ Choosing the package (organizer only) ============

-- p_package_id null = back to collecting suggestions.
create or replace function public.choose_package(p_trip_id uuid, p_package_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.trips where id = p_trip_id and organizer_id = (select auth.uid())) then
    raise exception 'only the organizer can choose';
  end if;
  if p_package_id is not null and not exists (
    select 1 from public.packages where id = p_package_id and depart_date >= current_date
  ) then
    raise exception 'package not available';
  end if;
  update public.trips
  set chosen_package_id = p_package_id,
      chosen_at = case when p_package_id is null then null else now() end,
      status = case when p_package_id is null then 'collecting' else 'decided' end
  where id = p_trip_id;
end;
$$;
revoke all on function public.choose_package(uuid, bigint) from public, anon;
grant execute on function public.choose_package(uuid, bigint) to authenticated;

-- The decision screen updates live for everyone.
alter publication supabase_realtime add table public.trips, public.recommendations;
