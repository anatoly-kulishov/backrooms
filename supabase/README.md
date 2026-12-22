# Supabase cloud saves and records

The game keeps local progress in `localStorage` and syncs it to Supabase when the two public environment variables are configured:

```sh
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable or anon key>
```

Add them to `.env.local` for local development and to the Vercel project environment variables for production. `VITE_SUPABASE_PUBLISHABLE_KEY` is accepted as an alias for `VITE_SUPABASE_ANON_KEY`. Never put `SUPABASE_SERVICE_ROLE_KEY` into the Vite build.

## Setup

1. Create a Supabase project.
2. Enable **Authentication > Providers > Anonymous sign-ins**.
3. Link the project and apply the SQL migrations with the Supabase CLI or paste them into the SQL editor in filename order:

   ```sh
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   Migrations live in `migrations/`:
   - `20261220000000_backrooms_cloud.sql`: base cloud schema, tables, RLS and leaderboard view.
   - The two subsequent migrations preserve compatibility with historical runs. Keep them in the migration history.
   - `20261223000000_reset.sql`: adds `reset_at` so a client reset hides older cloud saves and runs.

4. Deploy the run validation function. It accepts new runs for Level 0 and Level 1 only.

   ```sh
   supabase functions deploy submit-run --project-ref <project-ref>
   ```

5. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env.local` and to the Vercel project.

Without the environment variables the game stays fully local: `cloud.ts` does not create a client and the Records dialog shows that online records are not configured.

## Data model

Tables use the `backrooms_` prefix so they can share a project with other apps.

- `backrooms_players`: anonymous player profile and editable display name.
- `backrooms_campaign_state`: unlocked level index, collection and optional `reset_at` timestamp from the last client-side progress reset.
- `backrooms_progress`: latest checkpoint per level, with payload and update time.
- `backrooms_runs`: validated run history for all outcomes; the `backrooms_leaderboard_entries` view exposes verified escaped runs.

Row Level Security lets an authenticated player change only their own progress, state and profile. Runs can be inserted only by the `submit-run` Edge Function, which checks the JWT and validates the result structure before storing it. The function is a structural check, not a proof against a modified client.

## Client behavior

- Anonymous session is created on the first online launch when cloud config is present; if the browser starts offline, sync waits for the `online` event.
- Local storage stays the source of truth; sync merges remote progress by `updatedAt`, keeps the best record and unions the collection. A client reset records `resetAt` locally and ignores cloud progress and runs created at or before it.
- If the connected database has not applied `20261223000000_reset.sql` yet, the client detects the missing `reset_at` column (`42703`, `PGRST204` or a schema cache error) and continues syncing without it until the migration is applied.
- Finished runs are queued in `backrooms.cloud.runs.v1` and submitted when online; escaped verified runs feed the board, all outcomes feed personal stats.
- Settings edits the nickname and shows cloud sync state with a manual **Sync now** button.
- The title menu **Records** button loads the top 10 per level and generator version, highlights your row, shows personal stats and lets you replay a row seed.
- **Daily run** in the title menu starts the current level with the UTC date seed. **Copy run link** after a finished run copies a URL with its level and seed.
- Cloud never blocks gameplay: every request times out after 6 seconds, failed syncs retry twice, after 15 and 30 seconds, and then stop until the network returns or Sync now is pressed, and blocked or offline Supabase leaves the local game running with a local-mode status.
- While Supabase is unreachable, the top bar shows a **Local mode** badge (or **No network** when the browser is offline) and highlights Settings; the badge opens the settings panel with the full sync status and retry button.
