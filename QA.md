# Loop Lab phase-3 QA checklist

Status key: done (verified, how), open (not yet, why), blocked
(needs a key, a live project, or another slice). This file covers
the whole phase-3 backend; slice C owns schema, seed, and docs.
API and worker rows are listed so nothing falls between slices,
and their owners update the status.

## Schema and seed (slice C)

- [x] Migration parses as Postgres SQL: 0001 is 69 statements,
  0002 is 1, checked with a real Postgres grammar parser
  (pglast) on 2026-12-14. Parse only, not execution.
- [x] Every table has RLS enabled and explicit minimal grants to
  `service_role`; checked by script over the migration text,
  12 of 12 tables, no `GRANT ALL` statement.
- [x] No reserved words as column names; no table named
  `references`, no column named `column` (project 5 lesson).
- [x] pgcrypto pinned to public in the first statement.
- [x] Public policies cover only `is_public` runs and their
  attempts; revisions and tasks have no public policy by design.
- [x] `claim_run` revokes execute from public, anon, and
  authenticated, grants `service_role` only, pins `search_path`.
- [ ] Migration executed on a live Supabase project. Blocked:
  no project provisioned yet. `auth.uid()`, storage buckets, and
  the Supabase roles cannot be exercised locally. Run at deploy,
  fix forward with a new migration if needed.
- [ ] RLS behavior verified live: anon reads the public run and
  its attempts, reads nothing else; owner reads own rows only;
  anon cannot read revisions, tasks, or playbooks. Blocked on the
  live project above.
- [ ] `claim_run` under two competing workers: one winner, lease
  expiry makes a running run claimable, stale lease writes are
  rejected. Blocked on live project plus worker slice.
- [x] Demo tasks: all 12 reference solutions pass their
  `check(candidate)` tests locally (python3, 2026-12-14), prompts
  parse as function stubs, and every test set rejects a stub that
  returns None, so the tests are not vacuous.
- [x] Seed `--dry-run`: prints task set v1 (4/4/4), content hash,
  canaries, playbook version 0, budget rows (60,000 / 120,000 /
  200,000), meta, and makes no network calls.
- [x] Seed without env vars fails fast with a clear message and
  exit code 1, before any network call.
- [ ] Seed against live Supabase, twice: second run updates in
  place, budget `used_tokens` not reset, task count stays 12.
  Blocked on live project.
- [ ] `--upload-tests` lands 12 files in the private test-bodies
  bucket and anon cannot read them. Blocked on live project.

## API routes (API slice)

- [ ] `GET /api/health` returns DB status, standard error shape
  when the DB is unreachable.
- [ ] Every owner route rejects signed-out requests; private run
  detail returns no data signed out.
- [ ] Public run detail payload contains no `delta_text`, no test
  bodies, no canary strings.
- [ ] Enqueue enforces `daily_run_quota` and day cap before
  creating a row; refusal creates nothing.
- [ ] Input validation on every route, one error shape, no stack
  traces in responses.
- [ ] Retry and replay create new work without mutating the
  original run.
- [ ] Caps read and save round-trip; invalid cap values rejected.
- [ ] Run export JSON and CSV carry provenance and transcript
  references only. Account export counts match the dashboard.
- [ ] Account delete: typed confirmation enforced, cascade
  complete, log line written first, demo run goes offline.
- [ ] Magic-link send and callback work; profile row created on
  first sign-in.
- [ ] Analytics events land in `events` with aggregates only.

## Worker (worker slice)

- [ ] Stub mode end to end: claim, attempt, grade, reflect,
  curate, verdict, with no keys set.
- [ ] Per-attempt limits: 10 steps, 5 minutes, 8,000 tokens, each
  mapping to status `error` with the right `grade_reason` label.
- [ ] Token caps halt a run as `capped` with `halt_reason` set;
  tokens stop growing after the halt.
- [ ] Lease heartbeat extends only on attempt progress; killed
  worker, lease expiry, reclaim, no duplicate attempts.
- [ ] Sandbox: agent code has no network, no package install,
  three tools only; a call outside the list is a grading error.
- [ ] Prompt allow-list: solver, reflector, and curator prompts
  contain no test body and no canary string; leak check runs
  after every revision and blocks on a hit.
- [ ] Promotion rule decided on val only, gain beats
  max(noise spread, one task), time and token bands checked.
- [ ] Real Groq run with a key: token counts recorded, caps hold,
  429 handling backs off instead of retrying past a cap. Blocked:
  needs the free Groq key from Abdullah.

## Deploy-time checks (phase-6, listed so they are not lost)

- [ ] Supabase Auth site URL and redirect URLs point at the live
  domain before the first sign-in.
- [ ] Worker wake path chosen and verified: UptimeRobot ping or
  the pg_cron template in 0002 with extensions enabled and the
  schedule visible in `cron.job`.
- [ ] 60-task HumanEval subset imported as a new task set version
  before the real protocol run; demo set numbers never presented
  as protocol results.
- [ ] Signed-in sweep on the live deploy: dashboard, run detail,
  playbook, settings, export, delete dialog (cancel path).

## Phase-4 frontend (2026-12-18)

Built from DESIGN-COPY.md in blueprint order: landing, dashboard,
run detail, playbook, revision detail, settings, login, docs,
terms, privacy, 404, error. Shared shell, attempts table (landing
and run detail use the same component), diff viewer, caps meters.

Verified locally, no Supabase env (fail-closed paths):

- [x] `next build` green, all 11 screens plus API routes.
- [x] `npm test` 20/20. Lint back to the pre-phase-4 baseline
  (5 errors, 1 warning, all in phase-2 gallery/density/beams).
- [x] Prod server sweep: `/`, `/docs`, `/terms`, `/privacy`,
  `/login`, `/design-system` 200; `/dashboard`, `/playbook`,
  `/settings` 307 to `/login?next=...`; unknown route 404;
  `/api/demo` 503 unconfigured, `/api/health` degraded.
- [x] Screenshots viewed: landing 1440 and 375, login, docs, 404.
  No horizontal overflow at 375 or 1440. Only console errors are
  the expected 503 from `/api/demo` and the 404 page itself.
- [x] Landing shows the honest placeholder with no demo run; no
  invented numbers anywhere.

Contract additions phase-4 needed from phase-3 (additive only):
`pass_count` and `task_count` in run payloads, `/api/demo` returns
`runs` (latest public run per split for the demo revision) next to
the existing `run`, and `/api/caps` returns the account `email`.

Deviations, recorded not silent:

1. Settings edits token caps, not dollar caps. The Dec 14 free
   route replaced dollars with tokens in phase-3, so the form
   follows the backend: per-iteration, per-run, per-day tokens
   plus iterations per day, same validation shape.
2. Cost renders as tokens on the strip, dashboard, and run
   detail. Dollar cost is 0 on the free tier; printing $0.00
   everywhere would be noise, not honesty.
3. Expanded attempts show grade reason, failing tests, assertion
   excerpt, first wrong step, and the transcript reference. The
   task prompt excerpt and tool-call list from DESIGN-COPY 6.3
   are not in the API shape; transcripts stay in storage. Add
   them to the attempt payload if the demo needs them.
4. Analytics `capture()` is a no-op without a PostHog key. All
   eight events are wired at their components; nothing is sent
   until a key exists.
5. Terms and Privacy carry real content now instead of waiting
   for phase-6; phase-6 still owns the human read.

Still unverified until deploy and keys: every signed-in screen
against real data, magic-link round trip, polling against a live
worker, chart and strip with real revisions, export downloads,
delete dialog against a real account. Phase-5 owns the
375/768/1440 screenshot pass over signed-in states.

## Phase-5 polish and QA (2026-12-19)

Lint baseline cleared first, properly, no disables: the gallery
SortHead moved to module scope (it remounted every render and
dropped focus after a sort click), useDensity reads localStorage
through useSyncExternalStore instead of setState in an effect,
and the beams path list is a module constant. `npm run lint` is
clean, `npm test` 20/20, `next build` green.

Screenshot sweep, prod build, no Supabase env: `/`, `/login`,
`/docs`, `/terms`, `/privacy`, `/design-system`, and a 404 at
375, 768, and 1440 (21 shots, all viewed at least at one width,
home and login at all three). Extra states: login with an expired
link banner, login with an invalid email, `/runs/abc` against the
fail-closed API, the gallery dialog open at 375, reduced motion,
and a keyboard tab walk on home and login.

- [x] No page-level horizontal scroll at any width. The elements
  that stick out sit inside clipped or scrollable regions on
  purpose: the hero beams, the runs table, the revision strip.
- [x] CLS at most 0.006 (home, from the demo fetch resolving).
  Everything else 0.001 or less.
- [x] Console clean except the expected 503 from `/api/demo` on
  the landing and the 404 page reporting itself. No failed
  assets, no page errors.
- [x] Focus rings visible on every tab stop: header links get a
  2px outline, buttons and inputs the ring token. The gallery
  dialog takes focus on open and closes on Escape.
- [x] Reduced motion: no running animations on the landing, the
  beams sit still, number ticker prints its final value.
- [x] Gated routes still 307 to `/login?next=...` (dashboard,
  playbook, settings, revision detail). `/runs/[id]` stays public
  by design and shows the load error state. API routes still
  fail closed: 503 unconfigured, health degraded.
- [x] Contrast remeasured from the token hex values: body text
  19.1:1, secondary 7.8:1 on background and 7.4:1 on card, fail
  text 6.9:1, badge pairs 5.2:1 to 10.4:1. All pass AA. The faint
  token (4.1:1) is used only for aria-hidden diff line numbers.
- [x] Inter loads through next/font, no images to alt, decorative
  icons are aria-hidden, icon buttons carry labels, form fields
  have labels plus described-by hints. No colored one-sided
  borders anywhere; the only one-sided borders are hairline
  dividers (table rows, card footers, header, footer).

Defects found and fixed:

1. Footer links were 20px tall with the browser default focus
   outline. They now match the header pattern at 36px, and the
   logo link and gallery back link got the same padding.
2. No skip link. Shell now starts with skip-to-content and the
   main landmark is its target.
3. Every EmptyState was an h3, including whole-page states with
   no h1 at all. It takes a heading level now: h1 for whole
   page, h2 on the dashboard, h3 inside sections.
4. Loading skeletons were silent to screen readers. A shared
   LoadingSkeleton announces through a status line; all five
   loading views use it.
5. Dialog, alert-dialog, and select animated at 100ms, below the
   150-300ms micro-interaction range. Now 200ms, confirmed in
   the browser (computed animation duration 0.2s).
6. An empty input nearly vanished on the card: the border token
   measures 1.26:1 there. Input and select borders use the
   border-strong token now.
7. Sort header buttons were 16px tall. Vertical padding brings
   them to 28px in the shell table and the gallery.
8. The login email error was not announced on submit. It is a
   live alert now, on top of aria-invalid and described-by.

Known, left alone on purpose: default buttons and inputs are
32px and the xs size is 24px. That is the dense scale approved
in phase-2, and 24px still meets the WCAG AA target minimum.
The field border at border-strong is 1.68:1, visible but under
the 3:1 non-text guideline; raising it further means a new token,
which is a design decision, not a polish fix.

Still unverified until deploy and keys: every signed-in screen
against real data (dashboard, playbook, revision detail, run
detail with attempts, settings forms and delete dialog), the
magic-link round trip, polling against a live worker, the chart
and revision strip with real revisions, export downloads, and
the 375/768/1440 pass over those signed-in states. The landing
demo table with a real completed run is also unseen; only the
honest empty state has rendered.

## Phase-6 launch readiness (2026-12-20)

Launchable, not launched. Code-side launch work is done; the deploy
itself needs Abdullah's accounts and keys, step by step in
DEPLOY.md.

What shipped:

- OG image `public/og.png` (1200x630, rendered from the DESIGN.md
  tokens with real Inter, viewed: interval bar, no invented
  numbers) plus full metadata in the root layout: metadataBase,
  title template, Open Graph, Twitter card. `robots.txt` keeps
  the API, gated pages, login, and the gallery out of the index;
  `sitemap.xml` lists only the four public pages.
- README rewritten for strangers: what it proves, honest status
  (not deployed, no demo run yet, 12 authored tasks, E2B stub),
  key-free quickstart, how to reproduce a number, docs map.
- CHANGELOG.md started at 0.1.0.
- DEPLOY.md: Groq and E2B keys, Supabase project in the Flux org,
  migration and seed, Vercel on the real account (team Shah) with
  the SSO-protection gotcha, site-URL audit before first sign-in,
  Render worker, pg_cron tick driver plus UptimeRobot monitors,
  verification sweep with the mandatory signed-in check, demo-run
  protocol paced by the free tier, manual backups (Supabase free
  has none automatic), rollback for app, worker, database, and
  leaked keys.
- Terms and Privacy already carried real content from phase-4.
  Privacy fixed where it claimed E2B runs the sandbox; grading
  runs on the worker until the E2B adapter is verified. The human
  read is still Abdullah's.

Defects found and fixed, all in the env contract, which is exactly
the class that breaks a first deploy:

1. `.env.example` named variables the code never reads:
   `GROQ_BASE_URL` (worker reads `LLM_BASE_URL`),
   `SANDBOX_PROVIDER=e2b` (worker reads `SANDBOX`, and `e2b` would
   have selected the unverified stub adapter), `WORKER_URL` and
   the PostHog pair (nothing reads them). Following the old file
   would have deployed a worker with the wrong sandbox and no
   base-URL override. Rewritten to match the code, host by host.
2. The run-config stamp disagreed with the worker: the app stamped
   temperature 0 and seed 42 by default, the worker ran 0.2 and
   seed 7. A stamped config that does not match what ran breaks
   the reproduce-a-number promise. Defaults aligned to 0.2 and 42
   on both sides, test updated, empty-string env no longer stamps
   0.

Verification, local production build, no Supabase env: `npm test`
20/20, worker unittest 19/19, lint clean, `next build` green with
`/robots.txt` and `/sitemap.xml` static. Sweep: `/`, `/login`,
`/docs`, `/terms`, `/privacy`, `/og.png`, `/robots.txt`,
`/sitemap.xml` 200; gated 307 to login; `/api/health` 503
degraded, `/api/demo` and `/api/account` 503 fail-closed, account
delete refuses before any write when unconfigured. OG tags and
title template present in served HTML. Seed dry-run clean (12
tasks, 4/4/4, hashes printed).

Still unverified until deploy and keys: everything phase-5 listed,
plus export and delete against real rows (verified here only as
fail-closed), the pg_cron tick firing, UptimeRobot monitors,
backups, and the demo run itself. Export and delete steps are in
the DEPLOY.md sweep; delete is checked by canceling the dialog,
never on the real account.
