# Loop Lab backend

Phase-3 backend notes: schema, seed, caps, auth, and the contract
the frontend builds against. Product plan: PLAN.md 0.3. Screen and
data contract: DESIGN-COPY.md 13 and 16.

## Shape

Three parts, one source of truth:

- Next.js app (Vercel): dashboard, landing, API routes. It enqueues
  runs and serves shaped data. It never calls the LLM and never
  runs agent code.
- FastAPI worker (Render free): claims queued runs, runs the agent
  loop, grades attempts in a sandbox, reflects, curates, writes
  results back. One pinned model for solver and reflector: Groq
  `openai/gpt-oss-120b` on the free tier.
- Supabase: Postgres (queue, record, source of truth), Auth (magic
  link), Storage (private buckets for transcripts and test bodies).

If the worker sleeps or restarts mid-run, the run lease expires and
the next claim picks the run up again. Progress is per task, so a
restarted worker resumes at the next ungraded task.

## Data model

Migration: `supabase/migrations/0001_schema.sql`. Twelve tables,
RLS on every one, explicit minimal grants to `service_role` on
every one, no `GRANT ALL` to anon or authenticated anywhere.

| Table | Holds |
|---|---|
| `meta` | key/value, including `schema_version` |
| `profiles` | app state per auth user, `daily_run_quota` default 12 |
| `task_sets` | one row per versioned set, content hash, split counts |
| `tasks` | prompt, split, test and reference hashes, canary. No test bodies |
| `playbooks` | immutable versions, `full_text`, parent link |
| `iterations` | one reflect/curate/replay cycle, step, lease |
| `runs` | one revision replayed on one split, lease, interval, tokens |
| `attempts` | one task in one run, verdict, failing tests, transcript ref |
| `revisions` | curator candidate, verdict, gain, noise, `run_config` |
| `reflections` | failure cluster plus lesson per run |
| `budgets` | token caps per scope and window |
| `events` | product events, aggregates only |

Queue mechanics live in the rows, not in a broker. `claim_run`
(p_worker, p_lease_seconds) is a security-definer RPC, execute
granted to `service_role` only. It picks the oldest queued run, or
a running run whose lease expired, `FOR UPDATE SKIP LOCKED`, sets
a fresh `lease_id` and `locked_until`, and returns the row. Every
later write for that run must match its lease, so a stale worker
cannot overwrite a reclaim. `attempts` is unique on
(run_id, task_id), so a task cannot be double-counted. On reclaim,
orphaned `running` attempts are deleted and the task re-queues.

Storage buckets, both private, no storage policies (service role
only): `transcripts` (one file per attempt, named by
`attempts.transcript_ref`) and `test-bodies` (test code per task,
read only by the grader).

`supabase/migrations/0002_pg_cron.sql` is a manual template, not a
live schedule: pg_cron plus pg_net pinging the worker `/tick`
endpoint every minute, with the bearer secret in Vault. It runs as
a no-op until someone enables the extensions in the dashboard and
uncomments the template. UptimeRobot pinging the worker health URL
is the simpler wake path; pick one at deploy.

## Caps

Zero budget, so caps are tokens, not dollars. The `usd` columns
stay for the record and default to 0.

| Cap | Value | Where |
|---|---|---|
| Per run | 60,000 tokens | `budgets` scope `run`, checked against `runs.tokens_used` |
| Per iteration | 120,000 tokens | `budgets` scope `iteration` |
| Per day | 200,000 tokens | `budgets` scope `day` |
| Iterations per day | 3 | worker check before starting an iteration |
| Runs per user per day | 12 | `profiles.daily_run_quota`, checked at enqueue |

A run that hits a cap stops with status `capped` and `halt_reason`
naming the cap. It never retries past a cap. The day window is the
UTC day; budget rows are created by the seed (and by the worker or
API when a new day starts), because the window depends on the
date, so the migration does not create them.

Per attempt limits from PLAN 0.3 still hold: max 10 agent steps,
max 5 minutes, max 8,000 tokens. Terminal labels map to attempt
status `error` with the label in `grade_reason`: "timeout
(5-minute cap)", "step limit (10 steps)", "token limit (8,000
tokens)".

## API routes

The route contract phase-4 builds against (DESIGN-COPY 16). Field
names there are fixed; routes may add fields, never rename.
Implementation lives in the phase-3 API slice; this list is the
contract, and any route not yet landed is marked in QA.md.

| Route | Auth | Purpose |
|---|---|---|
| `GET /api/health` | public | uptime check, DB reachability |
| `GET /api/runs` | owner | runs grouped by revision |
| `POST /api/runs` | owner | enqueue a run (quota and cap checks first) |
| `GET /api/runs/[id]` | public if `is_public`, else owner | run with attempts |
| `POST /api/runs/[id]/retry` | owner | requeue a failed or capped run |
| `POST /api/runs/[id]/replay` | owner | replay that revision on a split |
| `GET /api/runs/[id]/export?format=json\|csv` | owner, or public run | run export with provenance |
| `GET /api/revisions` | owner | revision list with verdicts |
| `GET /api/revisions/public` | public | summary fields only, never `delta_text` |
| `GET /api/revisions/[version]` | owner | revision with diff |
| `GET /api/playbook` | owner | current playbook |
| `POST /api/iterations` | owner | start reflect, curate, replay as one job |
| `GET /api/caps` | owner | caps and usage today |
| `PUT /api/caps` | owner | save caps |
| `GET /api/account/export` | owner | one JSON file, no transcript bodies |
| `DELETE /api/account` | owner | account delete, cascade below |
| magic-link send and callback | public | Supabase Auth |

Error shape is one consistent JSON object with a stable code and a
plain message; validation runs on every input before any write.
Run and iteration creation return 202 with the queued row; the
dashboard polls at 5s, no faster.

## Auth

Supabase magic link. Sign-up is closed in v1: one account exists.
The signed-in gate lives in `src/proxy.js` (a root `proxy.js` is
silently ignored, the project 5 lesson). API routes check the
session server-side on every owner route; the proxy is a gate, not
the only check.

RLS is the second wall, for direct database reads: public select
on runs where `is_public` and on their attempts; owner select on
own runs, iterations, profile, attempts, and reflections.
Everything else (tasks, playbooks, revisions, budgets, events,
meta, task sets) has RLS on and no policy, so only the service
role reads it, through API routes that shape the response. That is
how revision summaries reach the landing without `delta_text`
ever being public, and how prompts of public run tasks are served
scoped to the run instead of opening the tasks table.

The worker writes to Supabase directly with the service role key.
Calls from the worker to the dashboard API use a separate bearer
secret, `WORKER_SECRET`. The Groq key is read only by the worker
process, never by the Next.js app. No secret goes in chat, code,
or git; `.env.example` documents names only.

Before the first sign-in on a deploy, audit the Supabase Auth site
URL and redirect URLs against the live domain. A leftover
localhost site URL makes every magic link dead on arrival (the
project 2 lesson, repeated since).

## Test-set separation

Separation is by access and input allow-list, because one worker
process runs the whole loop:

- Test bodies are not in the database. `tasks` stores the prompt,
  hashes, and a canary string. Bodies live in `scripts/tasks.json`
  and in the private `test-bodies` bucket.
- Only the grader fetches a test body, per attempt, and returns
  pass/fail plus failing test names and assertion output.
- Solver, reflector, and curator prompts get an allow-list: task
  text, transcript, failing test names, error output. Never a test
  body, never expected output.
- Each task has a canary string (`canary-<slug>-<hash8>`, derived
  from the test body hash so it never appears in the prompt). After
  each revision, the leak check greps the playbook, all loop
  prompts, and transcripts for canary strings. A hit sets
  `revisions.canary_hit`, fails `leak_check_passed`, and blocks
  the revision.
- The test split is loaded only by the grader path. Promotion is
  decided on val only; train fed the reflector, so deciding on
  train would be fitting to train.

## Seed

`scripts/seed.mjs`, no dependencies (fetch plus node:crypto):

```
node scripts/seed.mjs --dry-run        # print the plan, no network
node scripts/seed.mjs                  # upsert into Supabase
node scripts/seed.mjs --upload-tests   # also upload test bodies
```

Env for a real run: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
It seeds task set `v1` (source `authored-demo`, 4 train / 4 val /
4 test from `scripts/tasks.json`), baseline playbook version 0,
budget rows for today (run 60,000, iteration 120,000, day
200,000), and meta rows. Idempotent: task set, tasks, and playbook
upsert in place; budget rows are insert-only, so a re-seed never
resets `used_tokens` mid-day. It does not create a profile; the
profile row comes from the first magic-link sign-in.

The 12 demo tasks are original, written for wiring: simple
functions, assert-based `check(candidate)` tests, reference
solutions verified locally. They are not the protocol set. The
full 60-task HumanEval subset import (25 train / 25 val / 10 test)
replaces this set as a new task set version before the real
protocol run. That import is a deploy-time step; nothing in the
seed fetches from the web.

## Run locally (stub mode)

No keys needed to build or test the backend shape:

1. `node scripts/seed.mjs --dry-run` prints exactly what a seed
   would write, hashes and canaries included.
2. The worker runs with a stub LLM adapter and the local sandbox
   fallback when no Groq or E2B key is set, so the loop, grading,
   caps, and lease logic are testable end to end on canned
   completions. Exact env names for stub mode live with the worker
   slice (its `.env.example`); the rule is that a missing key
   selects the stub, never a crash and never a paid call.
3. The Next.js app runs with `npm run dev`; without Supabase env
   vars the API routes must fail with the standard error shape,
   not hang.

## Export and deletion

From DESIGN-COPY 13, implemented server-side:

- Run export: JSON (run, attempts, provenance: task set version
  and hash, playbook hash, model, temperature, seed) and CSV (one
  row per attempt). Filenames `loop-lab-run-r-014.json` /
  `.csv` style, keyed by run number.
- Account export: one JSON file, profile, runs, attempts,
  reflections, budgets. Transcript references only, never bodies.
- Account delete is the only destructive flow. Cascade: profile,
  auth user, runs, attempts, reflections, budgets, events, and
  transcript files for those runs. One transaction where the
  database allows it; the bucket delete runs after the rows commit
  and a failure there is logged and retried. One structured log
  line (user id, timestamp, row counts, no email, no content) is
  written before the rows are removed. There is no audit table in
  v1; the log is the audit trail.
- No run delete, no playbook edit or revert. Runs are the record;
  revisions are immutable.

## OWASP basics checklist

Checked means true of this slice (schema, seed, contract). Open
items belong to the API and worker slices or to deploy.

- [x] Least-privilege grants: service role writes, anon and
  authenticated select only where a policy scopes it, no
  `GRANT ALL`.
- [x] RLS on every table, including tables with no policy.
- [x] `claim_run` execute revoked from public, anon, and
  authenticated; service role only. Security definer with a pinned
  `search_path`.
- [x] Private storage buckets, no storage policies for anon or
  authenticated.
- [x] Test bodies and reference solutions never stored in the DB;
  hashes only.
- [x] No secrets in code, seed, or docs; seed reads keys from env
  and never prints them.
- [x] Caps and quota enforced server-side by design (enqueue and
  worker checks), not trusted from the client.
- [ ] Input validation on every API input, consistent error shape
  (API slice; verify per route in QA.md).
- [ ] Auth check on every owner route, not only the proxy (API
  slice).
- [ ] Agent code runs only in the sandbox: no network, no package
  install, three tools only (worker slice).
- [ ] Prompt allow-list enforced in code, canary leak check runs
  after every revision (worker slice).
- [ ] Supabase Auth site URL and redirect URLs audited on the live
  domain before first sign-in (deploy).
- [ ] Structured logs carry no secrets, no transcript content, no
  email (API and worker slices).

## Manual QA checklist

Per endpoint and page. Status lives in QA.md; this is the list.

- `GET /api/health`: 200 with DB connected; 503 shape when DB is
  unreachable, no stack trace.
- Enqueue run signed out: 401. Signed in over quota: clear refusal,
  no row created. Over day cap: refused or queued-and-capped per
  contract, never silently run.
- Run detail for the public demo run signed out: 200, attempts
  visible, no `delta_text`, no test bodies anywhere in payload.
- Run detail for a private run signed out: 404 or 401, never data.
- Retry a failed run: new attempt rows, old run unchanged.
- Start iteration: step status moves reflect, curate, replay;
  second start same day past 3 iterations is refused.
- Caps save: invalid values (negative, non-numeric) rejected with
  inline error shape; valid save reflected in usage meter.
- Export run JSON and CSV: provenance present, transcript refs
  only. Export account: counts match dashboard.
- Delete account with wrong typed confirmation: refused. With
  DELETE: session ends, public demo run offline, log line present.
- Magic link: email arrives, link lands on the live domain (not
  localhost), session persists across reload.
- Worker: kill it mid-run; after lease expiry the run is
  re-claimed and finishes without duplicate attempts.
- Cap halt: set a tiny run cap, start a run, status `capped`,
  `halt_reason` names the cap, tokens stop growing.

## Deviations from PLAN

Recorded, not silent:

1. Model: Groq only, `openai/gpt-oss-120b` for solver and
   reflector, free tier. PLAN named one pinned small model with a
   dollar budget; the paid pins were dropped on 2026-12-14 (zero
   budget). One provider for both roles also means one shared
   daily token allowance, which is why the day cap is 200,000.
2. Caps are token caps (run 60,000, iteration 120,000, day
   200,000, 3 iterations/day, quota 12 runs/day). PLAN dollar caps
   ($5/day, $0.25/run) are superseded. `usd` columns kept, default
   0, so cost can be recorded later without a migration.
3. Task set: 12 authored demo tasks (4/4/4) for phase-3 wiring.
   PLAN wanted the 60-task HumanEval subset (25/25/10) from day
   one; the import is now a deploy-time step before the real
   protocol run, landing as a new task set version. Numbers from
   the demo set prove wiring, not playbook quality.
4. `revisions.status` adds `pending` for a candidate whose replay
   has not finished. DESIGN-COPY 16 shows kept/dropped; pending is
   the pre-verdict state the worker needs, and the frontend maps
   it to a running state.
5. `iterations` is a table of its own (PLAN folded iteration state
   into runs and revisions). DESIGN-COPY 16 needs a start-iteration
   job with step status, so the job gets a row and a lease.
6. `runs.pass_count` and `runs.task_count` are stored next to the
   interval, so headlines render without recounting attempts.

## Unverified without keys or live Supabase

Honest list. None of this blocks phase-4; all of it blocks calling
phase-3 done in production.

- The migration has not run against a live Supabase project. It
  parses as Postgres SQL and was checked by eye against project 5
  lessons (reserved words, grants, pgcrypto pin), but
  `auth.uid()`, the storage buckets insert, and the
  anon/authenticated/service_role roles only exist on Supabase.
  First run happens at deploy; fix forward with a new migration if
  anything bites.
- The seed has only run with `--dry-run` (and the missing-env
  failure path). PostgREST upsert conflict targets and the storage
  upload call are written to the documented shapes, untested live.
- `claim_run` lease behavior under two competing workers is
  reasoned, not load-tested.
- Groq rate limits and real token counts per attempt are unknown
  until the first real run; the caps may need tuning after it.
- Sandbox grading (E2B or local fallback) is the worker slice;
  test-body fetch from the bucket is untested until both exist.
