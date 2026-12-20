# Deploy guide

Loop Lab deploys in three pieces, all free tier: Supabase (database,
auth, storage), Vercel (Next.js app), Render (Python worker). Plus a
free Groq key for the model. Nothing here needs a card.

Order matters in two places: the Supabase site URL needs the final
Vercel domain, and the seed needs the Supabase keys. The steps below
are in an order that works.

## 0. Keys to get first

- **Groq API key** (console.groq.com, free, no card). The worker
  calls `openai/gpt-oss-120b` with it. Without it the worker uses a
  stub LLM and runs prove nothing.
- **E2B API key** (e2b.dev, free). Optional for the first deploy:
  the E2B adapter is a typed stub until verified against a real
  key, so the worker runs `SANDBOX=local` until that verification
  happens. Get the key now, flip the sandbox after.
- **WORKER_SECRET**: generate locally, long and random, for example
  `openssl rand -hex 32` in Git Bash. It guards the worker tick
  endpoint. Never paste it in chat; it goes into Render env and
  Supabase Vault only.

## 1. Supabase project

Use the **Flux** organization (the newer account). The old org is at
the 2-project free limit; Flux has room for this as its second
project.

1. New project, name `loop-lab`, region `ap-northeast-1` (same as
   flag-debt-collector). Save the database password somewhere safe;
   it is shown once.
2. SQL editor: paste and run `supabase/migrations/0001_schema.sql`
   whole. It creates 12 tables with RLS and minimal grants, the
   claim RPCs, and the two private buckets (`transcripts`,
   `test-bodies`). If it errors, stop and read the error; do not
   run it twice hoping.
3. Check: Table editor shows the 12 tables, Storage shows both
   buckets as private.
4. Project settings, API: copy the project URL, the anon
   (publishable) key, and the **legacy service_role JWT**. The
   new-style `sb_secret_` key was rejected with 401 by another
   project's gateway; use the legacy JWT until a new-style key is
   verified against this project.
5. Seed from your machine (repo root, PowerShell or Git Bash):

   ```bash
   SUPABASE_URL=<project url> SUPABASE_SERVICE_ROLE_KEY=<legacy jwt> \
     node scripts/seed.mjs --upload-tests
   ```

   This upserts the 12 demo tasks, baseline playbook v0, budget
   rows, and uploads test bodies to the private bucket. It is
   idempotent; re-running is safe and never resets used tokens.

## 2. Vercel app

Account check first, this has bitten before: the real account is
**abdullahshaak@gmail.com**, team **Shah**. Not the other account.

1. Add New, Project, import `abdullah129026/loop-lab`. Framework
   preset Next.js, root directory `./`, no build overrides.
2. Environment variables (Production and Preview):

   | Var | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
   | `SUPABASE_URL` | same project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | legacy service_role JWT |
   | `LLM_MODEL` | `openai/gpt-oss-120b` |
   | `LLM_TEMPERATURE` | `0.2` |
   | `RUN_SEED` | `42` |

   `NEXT_PUBLIC_SITE_URL` only if the production domain ends up
   different from `loop-lab.vercel.app`.
3. Deploy. If the site redirects to a Vercel login page, the new
   project got SSO protection by default: Project settings,
   Deployment Protection, turn Vercel Authentication off for
   production. (Project 5 hit exactly this.)
4. Note the production domain. Everything below uses it.

## 3. Supabase auth URLs (before anyone signs in)

Authentication, URL Configuration:

- Site URL: `https://<production domain>`
- Redirect URLs: `https://<production domain>/**`

The default site URL is localhost and stays localhost until changed
by hand; magic links sent before this fix point at localhost and
are dead. Fix the URLs first, then request a fresh link. There is
no sign-up: the magic link goes to the one account email, and the
first sign-in creates the profile.

Default Supabase email has tight rate limits. Fine for one user.
Custom SMTP (Resend) is the upgrade if links start failing.

## 4. Render worker

1. New, Web Service, connect the same repo. Runtime: Docker.
   Root directory: repo root. Dockerfile path: `worker/Dockerfile`.
   Instance type: Free.
2. Environment variables:

   | Var | Value |
   |---|---|
   | `SUPABASE_URL` | Supabase project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | legacy service_role JWT |
   | `GROQ_API_KEY` | from step 0 |
   | `WORKER_SECRET` | from step 0 |
   | `LLM_MODEL` | `openai/gpt-oss-120b` |
   | `LLM_TEMPERATURE` | `0.2` |
   | `LLM_SEED` | `42` |
   | `SANDBOX` | `local` (until E2B is verified) |
   | `E2B_API_KEY` | from step 0, can stay unset at first |

   `PORT` is set by Render; do not set it.
3. Deploy, then check `https://<worker>.onrender.com/health`
   answers. First hit after idle takes about a minute; that is
   Render free waking up, not a bug.
4. Check the tick guard: `POST /tick` with no Authorization header
   must return 401. A 200 means the secret is not set.

## 5. Wake path and monitors

Render free sleeps after about 15 idle minutes, and a sleeping
worker claims nothing. Two pieces:

- **Tick driver (primary):** pg_cron inside Supabase POSTs `/tick`
  every minute. Follow `supabase/migrations/0002_pg_cron.sql`: it
  is a commented template with the exact steps. Enable the pg_cron
  and pg_net extensions in the dashboard first (Database,
  Extensions), put WORKER_SECRET in Vault, then schedule. Verify
  with `select jobname, schedule, active from cron.job;` A
  schedule that was never created looks exactly like one that is
  running until you look (project 4 lesson).
- **UptimeRobot (free):** two HTTP monitors, 5-minute interval:
  `https://<production domain>/api/health` and
  `https://<worker>.onrender.com/health`. The app monitor is the
  uptime check; the worker monitor doubles as a keep-alive.

One tick processes one queued job. Runs are sequential by design;
the lease logic carries a run across a worker restart.

## 6. Verification sweep (before calling it live)

Build green proves nothing. Check the real deployment:

- Public, expect 200: `/`, `/login`, `/docs`, `/terms`, `/privacy`,
  `/og.png`, `/robots.txt`, `/sitemap.xml`.
- Gated signed-out, expect 307 to `/login?next=...`: `/dashboard`,
  `/playbook`, `/settings`.
- `GET /api/health` returns `{"status":"ok","db":"connected"}`.
- Worker `/health` answers, `/tick` without the secret returns 401.
- **Signed-in sweep, mandatory:** request a magic link, sign in,
  open dashboard, playbook, settings. Redirects mask crashes; only
  a real session renders those pages.
- Settings: export downloads one JSON file with your runs in it.
  Account delete is verified by reading the dialog and canceling;
  actually deleting is a one-way door that takes the demo run
  offline, so do not test it on the real account.
- Read the newest Vercel runtime logs after the sweep. Quote the
  first error line before guessing at a cause.

## 7. The demo run (the point of the project)

Protocol from PLAN.md, paced by the Groq free tier (200k tokens a
day, shared): three baseline runs to measure noise, two iterations
(reflect, curate, replay), then the held-out test split exactly
once on the final revision. At the token caps this spreads over
several days; that is expected, not a stall. Never change the
solver model mid-series.

Before the demo run goes public: transcripts are redacted at write
time, and a secret scan (gitleaks or equivalent) passes over the
stored transcripts. If the loop finds no improvement, the landing
says "No improvement found" and that is the result. Launch with
the honest number either way.

## Backups

Supabase free tier has no automatic backups. The record here is
runs, attempts, and revisions, so back it up by hand: Supabase
dashboard, Database, Backups for the manual dump path, or
`pg_dump` against the connection string, after each demo-run day
and before any migration. Storage buckets (transcripts, test
bodies) are not in a database dump; test bodies re-upload from
`scripts/seed.mjs --upload-tests`, transcripts do not come back,
so treat the bucket as part of the record.

## Rollback

App: Vercel, Deployments, instant rollback to the previous
production deployment; note its ID before deploying so rollback is
one click. Worker: Render, redeploy the previous commit; in-flight
runs survive on their leases and resume at the next ungraded task.
Database: migrations are forward-only, so rollback means restoring
the last manual dump, which is why the dump happens before a
migration, not after. If a key leaks: rotate it at the provider,
update the env var on the one host that reads it (Groq and E2B on
Render, service role on both), redeploy, and check logs for use
you do not recognize.
