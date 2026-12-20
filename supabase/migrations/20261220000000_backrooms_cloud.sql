-- Backrooms cloud saves, run history and leaderboard.
-- Progress stays local-first in the client; these tables mirror it per anonymous player.

create table if not exists public.backrooms_players (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Guest'
    check (char_length(display_name) between 1 and 24),
  created_at timestamptz not null default now()
);

create table if not exists public.backrooms_campaign_state (
  player_id uuid primary key references auth.users (id) on delete cascade,
  unlocked integer not null default 0 check (unlocked between 0 and 3),
  collection jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.backrooms_progress (
  player_id uuid not null references auth.users (id) on delete cascade,
  level_id text not null check (level_id in ('level0', 'level1', 'poolrooms', 'level3')),
  generator_version integer not null check (generator_version > 0 and generator_version <= 1000000),
  seed bigint not null check (seed >= 0 and seed <= 4294967295),
  checkpoint text not null check (char_length(checkpoint) <= 64),
  elapsed double precision not null check (elapsed >= 0 and elapsed <= 86400),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (player_id, level_id)
);

create table if not exists public.backrooms_runs (
  id bigint generated always as identity primary key,
  player_id uuid not null references auth.users (id) on delete cascade,
  level_id text not null check (level_id in ('level0', 'level1', 'poolrooms', 'level3')),
  generator_version integer not null check (generator_version > 0 and generator_version <= 1000000),
  seed bigint not null check (seed >= 0 and seed <= 4294967295),
  difficulty text not null default 'normal' check (difficulty in ('normal')),
  outcome text not null check (outcome in ('escaped', 'caught', 'abandoned', 'paused')),
  elapsed double precision not null check (elapsed >= 0 and elapsed <= 86400),
  rooms integer not null default 0 check (rooms >= 0 and rooms <= 100000),
  chases integer not null default 0 check (chases >= 0 and chases <= 100000),
  escapes integer not null default 0 check (escapes >= 0 and escapes <= 100000),
  captures integer not null default 0 check (captures >= 0 and captures <= 100000),
  events integer not null default 0 check (events >= 0 and events <= 100000),
  anomalies integer not null default 0 check (anomalies >= 0 and anomalies <= 100000),
  distance double precision not null default 0 check (distance >= 0 and distance <= 10000000),
  badges text[] not null default '{}'::text[],
  signals text[] not null default '{}'::text[],
  verified boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists backrooms_runs_leaderboard_idx
  on public.backrooms_runs (level_id, generator_version, difficulty, elapsed)
  where outcome = 'escaped';
create index if not exists backrooms_runs_player_idx on public.backrooms_runs (player_id, created_at desc);

create or replace view public.backrooms_leaderboard_entries as
with best as (
  select distinct on (player_id, level_id, generator_version, difficulty)
    player_id, level_id, generator_version, difficulty, elapsed, seed, badges, created_at
  from public.backrooms_runs
  where outcome = 'escaped' and verified
  order by player_id, level_id, generator_version, difficulty, elapsed asc, created_at asc
)
select
  b.player_id,
  coalesce(nullif(p.display_name, ''), 'Anonymous') as display_name,
  b.level_id,
  b.generator_version,
  b.difficulty,
  b.elapsed,
  b.seed,
  b.badges,
  b.created_at
from best b
left join public.backrooms_players p on p.id = b.player_id;

alter table public.backrooms_players enable row level security;
alter table public.backrooms_campaign_state enable row level security;
alter table public.backrooms_progress enable row level security;
alter table public.backrooms_runs enable row level security;

create policy players_select_self on public.backrooms_players
  for select to authenticated using (id = auth.uid());
create policy players_insert_self on public.backrooms_players
  for insert to authenticated with check (id = auth.uid());
create policy players_update_self on public.backrooms_players
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy campaign_state_own on public.backrooms_campaign_state
  for all to authenticated using (player_id = auth.uid()) with check (player_id = auth.uid());

create policy progress_own on public.backrooms_progress
  for all to authenticated using (player_id = auth.uid()) with check (player_id = auth.uid());

-- Runs are inserted only by the submit-run Edge Function with the service role.
create policy runs_select_own on public.backrooms_runs
  for select to authenticated using (player_id = auth.uid());

grant usage on schema public to anon, authenticated;
grant select, insert, update on public.backrooms_players to authenticated;
grant select, insert, update, delete on public.backrooms_campaign_state to authenticated;
grant select, insert, update, delete on public.backrooms_progress to authenticated;
grant select on public.backrooms_runs to authenticated;
grant select on public.backrooms_leaderboard_entries to anon, authenticated;
