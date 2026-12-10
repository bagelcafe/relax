-- 자연휴양림 빈방 찾기: initial schema

-- Monthly occupancy estimated from the 산림청 국립자연휴양림 예약정보 API (national forests only).
create table if not exists public.monthly_occupancy (
  forest_id       text        not null,           -- foresttrip institution id, e.g. '0111'
  year_month      text        not null,           -- 'YYYYMM'
  rate            numeric(5,4) not null,          -- 0..1
  weekend_rate    numeric(5,4) not null,
  booked_nights   integer     not null,
  room_count      integer     not null,
  cancelled_count integer     not null default 0,
  source          text        not null default 'forest_api',
  updated_at      timestamptz not null default now(),
  primary key (forest_id, year_month)
);

-- Short-lived cache of foresttrip month availability, shared across serverless instances.
create table if not exists public.vacancy_cache (
  cache_key  text        primary key,             -- '<forestId>:<category>:<YYYYMM>'
  payload    jsonb       not null,
  fetched_at timestamptz not null default now()
);

-- Resume point for the reservation backfill script.
create table if not exists public.backfill_progress (
  job        text        primary key,
  cursor     jsonb       not null,
  updated_at timestamptz not null default now()
);

alter table public.monthly_occupancy enable row level security;
alter table public.vacancy_cache     enable row level security;
alter table public.backfill_progress enable row level security;

-- Occupancy statistics are public information; anyone may read them.
drop policy if exists "monthly_occupancy is readable" on public.monthly_occupancy;
create policy "monthly_occupancy is readable"
  on public.monthly_occupancy for select
  to anon, authenticated
  using (true);

-- vacancy_cache and backfill_progress have no policies: only the server (secret key) can use them.
