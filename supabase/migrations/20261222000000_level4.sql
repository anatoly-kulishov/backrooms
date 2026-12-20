-- Allow Level 4 Abandoned Office in cloud progress and run history.
alter table public.backrooms_progress drop constraint if exists backrooms_progress_level_id_check;
alter table public.backrooms_progress add constraint backrooms_progress_level_id_check
  check (level_id in ('level0', 'level1', 'level2', 'poolrooms', 'level3', 'level4'));
alter table public.backrooms_runs drop constraint if exists backrooms_runs_level_id_check;
alter table public.backrooms_runs add constraint backrooms_runs_level_id_check
  check (level_id in ('level0', 'level1', 'level2', 'poolrooms', 'level3', 'level4'));
