-- Remember the last client-side progress reset so older cloud saves and runs do not return.
alter table public.backrooms_campaign_state
  add column if not exists reset_at timestamptz;

comment on column public.backrooms_campaign_state.reset_at is
  'Client reset timestamp; cloud progress and runs created at or before it are ignored.';
