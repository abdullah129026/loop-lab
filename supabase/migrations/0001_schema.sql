-- Loop Lab schema (phase-3). Run once, in order, on a fresh Supabase
-- project. Data model: PLAN.md 0.3. Frontend contract: DESIGN-COPY.md 16.
--
-- Rules carried from earlier projects:
--   * pgcrypto pinned to public (new Supabase projects install
--     extensions into the extensions schema, and gen_random_uuid
--     must resolve from public).
--   * Explicit minimal grants to service_role on every table. The
--     service role bypasses RLS but not grants, so a missing grant
--     fails writes with 42501.
--   * Never GRANT ALL to anon or authenticated. Anon and
--     authenticated get select only where a policy below scopes it.
--   * No reserved words as column names (project 5 shipped a
--     "column" column and a "references" table; both bit later).
--
-- Caps are token caps, not dollar caps: the model runs on a free
-- tier (Groq, openai/gpt-oss-120b for solver and reflector), so
-- usd columns stay for the record and default to 0.

create extension if not exists pgcrypto with schema public;

-- Small key/value store. schema_version is seeded at the end of this
-- file; the worker heartbeat can live here too.
create table public.meta (
  key text primary key,
  value text
);

-- One row per signed-in user. Supabase Auth owns identity; this row
-- carries app state only. Sign-up is closed in v1 (one account, magic
-- link), and daily_run_quota is the per-user enqueue cap.
create table public.profiles (
  id uuid primary key,
  email text,
  daily_run_quota int not null default 12 check (daily_run_quota >= 0),
  iterations_per_day int not null default 3 check (iterations_per_day >= 0),
  created_at timestamptz not null default now()
);

-- One row per versioned task set. content_hash covers the task
-- prompts, test hashes, and split assignment, so a run can name the
-- exact set it replayed. The demo set is source 'authored-demo'; the
-- 60-task HumanEval subset import lands as a new version before the
-- real protocol run.
create table public.task_sets (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  content_hash text,
  train_count int not null default 0 check (train_count >= 0),
  val_count int not null default 0 check (val_count >= 0),
  test_count int not null default 0 check (test_count >= 0),
  source text,
  created_at timestamptz not null default now()
);

-- One standalone function task per row. Test bodies are NOT stored
-- here: they live in the private test-bodies storage bucket and in
-- the seed file, and only the grader reads them (PLAN 0.3, test-set
-- separation). The hashes pin which test body and reference solution
-- a grade was produced against. canary is a unique planted string;
-- the leak check greps playbooks, loop prompts, and transcripts for
-- it after each revision, and a hit blocks the revision.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  task_set_id uuid not null references public.task_sets (id) on delete cascade,
  split text not null check (split in ('train', 'val', 'test')),
  slug text not null,
  title text,
  prompt text not null,
  entry_point text,
  test_ref text,
  test_code_hash text,
  reference_solution_hash text,
  canary text,
  created_at timestamptz not null default now(),
  unique (task_set_id, slug)
);
create index tasks_set_split_idx on public.tasks (task_set_id, split);

-- Immutable playbook versions. A revision is a new row; parent_id
-- names the version it was derived from. full_text stays owner-only
-- (served through the API, never a public policy).
create table public.playbooks (
  id uuid primary key default gen_random_uuid(),
  version int not null unique,
  full_text text not null,
  content_hash text,
  parent_id uuid references public.playbooks (id) on delete set null,
  created_at timestamptz not null default now()
);

-- One loop iteration: reflect on a finished run, curate a candidate
-- playbook, replay it. step names the current stage in plain words
-- for the dashboard. The lease columns mirror runs: a worker claims
-- an iteration the same way it claims a run, and a stale lease makes
-- the iteration claimable again. revision_id is set once the curator
-- writes the candidate revision.
create table public.iterations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed', 'capped')),
  step text,
  tokens_used int not null default 0 check (tokens_used >= 0),
  halt_reason text,
  based_on_run_id uuid,
  revision_id uuid,
  error text,
  locked_until timestamptz,
  lease_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index iterations_status_idx on public.iterations (status, created_at);
create index iterations_owner_idx on public.iterations (owner_id, created_at desc);

-- One revision replayed on one split. The lease columns are the job
-- queue: a worker claims a run by setting locked_until a few minutes
-- out plus a lease_id, heartbeats by extending the lease only while
-- attempt progress is written, and a completion update must match
-- its own lease. heartbeat_at is progress, not process liveness.
-- status 'capped' means a token cap halted the run; halt_reason
-- names the cap that fired. Only the demo run has is_public true.
-- pass_count and task_count are stored next to the interval so the
-- dashboard never has to recount attempts to render a headline.
create table public.runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  playbook_id uuid not null references public.playbooks (id),
  task_set_id uuid not null references public.task_sets (id),
  iteration_id uuid references public.iterations (id) on delete set null,
  revision_id uuid,
  split text not null check (split in ('train', 'val', 'test')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed', 'capped')),
  halt_reason text,
  is_public boolean not null default false,
  model text,
  model_version text,
  temperature numeric,
  seed int,
  locked_until timestamptz,
  lease_id text,
  locked_by text,
  heartbeat_at timestamptz,
  pass_count int not null default 0 check (pass_count >= 0),
  task_count int not null default 0 check (task_count >= 0),
  pass_rate numeric check (pass_rate is null or (pass_rate >= 0 and pass_rate <= 1)),
  wilson_low numeric check (wilson_low is null or (wilson_low >= 0 and wilson_low <= 1)),
  wilson_high numeric check (wilson_high is null or (wilson_high >= 0 and wilson_high <= 1)),
  started_at timestamptz,
  finished_at timestamptz,
  tokens_used int not null default 0 check (tokens_used >= 0),
  cost_usd numeric not null default 0,
  duration_s numeric,
  created_at timestamptz not null default now()
);
create index runs_status_idx on public.runs (status, created_at);
create index runs_owner_idx on public.runs (owner_id, created_at desc);
create index runs_playbook_idx on public.runs (playbook_id, created_at desc);

-- iterations points at runs and revisions, but both tables are
-- created after iterations, so the foreign keys land here. Set null
-- on delete: account deletion removes runs (DESIGN-COPY 13.1), and
-- an iteration row must not block that or cascade away with it.
alter table public.iterations
  add constraint iterations_based_on_run_fk
  foreign key (based_on_run_id) references public.runs (id) on delete set null;

-- One task inside one run. Unique on (run_id, task_id), so a stale
-- worker that wakes up cannot insert a duplicate row or double-count
-- a task; on reclaim, orphaned 'running' attempts are deleted and
-- the task is re-queued. Terminal labels (timeout, step limit, token
-- limit) map to status 'error' with the label in grade_reason
-- (DESIGN-COPY 16). transcript_ref points at a file in the private
-- transcripts bucket; transcripts are referenced, never inlined.
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.runs (id) on delete cascade,
  task_id uuid not null references public.tasks (id),
  status text not null default 'running'
    check (status in ('running', 'pass', 'fail', 'error')),
  failing_tests text[] not null default '{}',
  failure_excerpt text,
  grade_reason text,
  first_wrong_step int,
  steps int,
  tokens_used int not null default 0 check (tokens_used >= 0),
  duration_s numeric,
  transcript_ref text,
  started_at timestamptz,
  created_at timestamptz not null default now(),
  unique (run_id, task_id)
);
create index attempts_run_idx on public.attempts (run_id);
create index attempts_task_idx on public.attempts (task_id);

-- One curator candidate and its verdict. status 'pending' is the
-- candidate before its replay finishes; the promotion rule flips it
-- to kept or dropped (DESIGN-COPY 16 shows kept/dropped to the
-- frontend). run_config holds the model name and version,
-- temperature, seed, prompt hashes, and tool versions, so a
-- revision is reproducible from its row alone. delta_text stays
-- owner-only: the public landing gets revision summary fields
-- through the API, which selects summary columns only.
create table public.revisions (
  id uuid primary key default gen_random_uuid(),
  playbook_id uuid not null references public.playbooks (id),
  delta_text text,
  based_on_run_id uuid references public.runs (id) on delete set null,
  status text not null default 'pending'
    check (status in ('kept', 'dropped', 'pending')),
  drop_reason text,
  noise_at_decision numeric,
  gain numeric,
  intervals jsonb not null default '{}',
  leak_check_passed boolean,
  canary_hit boolean not null default false,
  run_config jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index revisions_playbook_idx on public.revisions (playbook_id);

alter table public.iterations
  add constraint iterations_revision_fk
  foreign key (revision_id) references public.revisions (id) on delete set null;
alter table public.runs
  add constraint runs_revision_fk
  foreign key (revision_id) references public.revisions (id) on delete set null;
create index runs_revision_idx on public.runs (revision_id);

-- Reflector output per run: one row per failure cluster, with the
-- lesson the curator may fold into the next playbook. The reflector
-- sees task text, transcripts, failing test names, and error output
-- only, never a test body.
create table public.reflections (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.runs (id) on delete cascade,
  failure_cluster text,
  lesson_text text,
  created_at timestamptz not null default now()
);
create index reflections_run_idx on public.reflections (run_id);

-- Token caps. Single user in v1, so budgets are global, not per
-- user; the check reads the one row for its scope and window.
-- Defaults: run 60000, iteration 120000, day 200000 tokens, which
-- matches the free-tier daily token allowance with headroom. The
-- rows themselves are created by scripts/seed.mjs, not here, because
-- window_start depends on the day the seed runs. usd_cap and
-- used_usd stay for the record and default to 0 on the free tier.
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('iteration', 'run', 'day')),
  token_cap int not null check (token_cap >= 0),
  usd_cap numeric not null default 0,
  used_tokens int not null default 0 check (used_tokens >= 0),
  used_usd numeric not null default 0,
  window_start timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (scope, window_start)
);

-- Product events, mirrored to PostHog when a key exists. Aggregates
-- only; never transcript content (DESIGN-COPY 14).
create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  name text not null,
  properties jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index events_user_idx on public.events (user_id, created_at desc);

-- Claim one run for a worker: the oldest queued run, or a running
-- run whose lease has expired (the worker slept, restarted, or died
-- mid-run). SKIP LOCKED keeps two workers from claiming the same
-- run. The claim sets a fresh lease_id; every later write for this
-- run must match that lease, so a stale worker that wakes up after
-- a reclaim cannot overwrite the new owner's progress. Returns no
-- row when the queue is empty.
create or replace function public.claim_run(p_worker text, p_lease_seconds int)
returns setof public.runs
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  picked_id uuid;
  lease_seconds int := least(greatest(coalesce(p_lease_seconds, 300), 30), 3600);
begin
  select r.id into picked_id
  from public.runs r
  where r.status = 'queued'
     or (r.status = 'running' and r.locked_until is not null and r.locked_until < now())
  order by r.created_at asc
  limit 1
  for update skip locked;

  if picked_id is null then
    return;
  end if;

  return query
  update public.runs
  set status = 'running',
      locked_by = p_worker,
      lease_id = gen_random_uuid()::text,
      locked_until = now() + make_interval(secs => lease_seconds),
      heartbeat_at = now(),
      started_at = coalesce(started_at, now())
  where id = picked_id
  returning *;
end;
$$;

-- Same claim shape for iterations, so the worker tick can pick up a
-- reflect/curate job with the same lease rules as a run.
create or replace function public.claim_iteration(p_worker text, p_lease_seconds int)
returns setof public.iterations
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  picked_id uuid;
  lease_seconds int := least(greatest(coalesce(p_lease_seconds, 300), 30), 3600);
begin
  select i.id into picked_id
  from public.iterations i
  where i.status = 'queued'
     or (i.status = 'running' and i.locked_until is not null and i.locked_until < now())
  order by i.created_at asc
  limit 1
  for update skip locked;

  if picked_id is null then
    return;
  end if;

  return query
  update public.iterations
  set status = 'running',
      lease_id = gen_random_uuid()::text,
      locked_until = now() + make_interval(secs => lease_seconds),
      updated_at = now()
  where id = picked_id
  returning *;
end;
$$;

-- Row level security, on for every table. Tables with no policy
-- below (meta, task_sets, tasks, playbooks, revisions, budgets,
-- events) are service-role only: the API reads them server-side and
-- returns shaped responses. That is deliberate for tasks (prompts of
-- public run tasks are served through the API, scoped to the run)
-- and for revisions (public summary fields through the API, which
-- never selects delta_text for a public response).
alter table public.meta enable row level security;
alter table public.profiles enable row level security;
alter table public.task_sets enable row level security;
alter table public.tasks enable row level security;
alter table public.playbooks enable row level security;
alter table public.iterations enable row level security;
alter table public.runs enable row level security;
alter table public.attempts enable row level security;
alter table public.revisions enable row level security;
alter table public.reflections enable row level security;
alter table public.budgets enable row level security;
alter table public.events enable row level security;

-- Public read: the demo run and its attempts, nothing else. Only
-- one run ever has is_public true (PLAN 0.3).
create policy runs_public_read on public.runs
  for select to anon, authenticated
  using (is_public = true);
create policy attempts_public_read on public.attempts
  for select to anon, authenticated
  using (exists (
    select 1 from public.runs r
    where r.id = attempts.run_id and r.is_public = true
  ));

-- Owner read: a signed-in user reads their own runs, iterations,
-- profile, attempts, and reflections. Writes go through the API and
-- the worker with the service role, so no insert/update/delete
-- policies for authenticated in v1.
create policy runs_owner_read on public.runs
  for select to authenticated
  using (owner_id = auth.uid());
create policy iterations_owner_read on public.iterations
  for select to authenticated
  using (owner_id = auth.uid());
create policy profiles_owner_read on public.profiles
  for select to authenticated
  using (id = auth.uid());
create policy attempts_owner_read on public.attempts
  for select to authenticated
  using (exists (
    select 1 from public.runs r
    where r.id = attempts.run_id and r.owner_id = auth.uid()
  ));
create policy reflections_owner_read on public.reflections
  for select to authenticated
  using (exists (
    select 1 from public.runs r
    where r.id = reflections.run_id and r.owner_id = auth.uid()
  ));

-- Minimal grants. service_role does all writes (API routes and the
-- worker). anon and authenticated get select only on the two tables
-- with public policies; authenticated also gets select on the
-- owner-read tables. A policy without a grant reads nothing, and a
-- grant without a policy reads nothing either; both halves are here
-- on purpose.
grant select, insert, update, delete on public.meta to service_role;
grant select, insert, update, delete on public.profiles to service_role;
grant select, insert, update, delete on public.task_sets to service_role;
grant select, insert, update, delete on public.tasks to service_role;
grant select, insert, update, delete on public.playbooks to service_role;
grant select, insert, update, delete on public.iterations to service_role;
grant select, insert, update, delete on public.runs to service_role;
grant select, insert, update, delete on public.attempts to service_role;
grant select, insert, update, delete on public.revisions to service_role;
grant select, insert, update, delete on public.reflections to service_role;
grant select, insert, update, delete on public.budgets to service_role;
grant select, insert, update, delete on public.events to service_role;

grant select on public.runs to anon, authenticated;
grant select on public.attempts to anon, authenticated;
grant select on public.iterations to authenticated;
grant select on public.profiles to authenticated;
grant select on public.reflections to authenticated;

-- claim_run is a worker-only RPC. Revoke the default public execute
-- first, then grant service_role only.
revoke all on function public.claim_run(text, int) from public;
revoke all on function public.claim_run(text, int) from anon;
revoke all on function public.claim_run(text, int) from authenticated;
grant execute on function public.claim_run(text, int) to service_role;
revoke all on function public.claim_iteration(text, int) from public;
revoke all on function public.claim_iteration(text, int) from anon;
revoke all on function public.claim_iteration(text, int) from authenticated;
grant execute on function public.claim_iteration(text, int) to service_role;

-- Private storage buckets. transcripts holds one file per attempt
-- (attempts.transcript_ref names it). test-bodies holds the test
-- code per task, readable only with the service role key; the
-- grader fetches a body per attempt and returns pass/fail plus
-- failing test names. No storage.objects policies are created, so
-- anon and authenticated cannot read either bucket. This insert is
-- Supabase-only (storage schema); on plain Postgres it fails, which
-- is one reason this file is marked untested outside Supabase.
insert into storage.buckets (id, name, public)
values ('transcripts', 'transcripts', false),
       ('test-bodies', 'test-bodies', false)
on conflict (id) do nothing;

-- Schema marker. Budget rows are seeded by scripts/seed.mjs (the
-- window depends on the run date), not by this migration.
insert into public.meta (key, value)
values ('schema_version', '1')
on conflict (key) do update set value = excluded.value;
