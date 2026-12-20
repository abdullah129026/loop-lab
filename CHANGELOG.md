# Changelog

All notable changes to Loop Lab. Terms changes land here too, as the
Terms page promises.

## 0.1.0, 2026-12-20

First launchable build. Not deployed yet; no real demo run has
completed, so no improvement numbers exist to report.

- Eval loop end to end: run, grade by hidden tests, reflect on
  failures through an allow-list, curate one playbook delta, replay
  and keep the revision only if the gain beats measured noise.
- Dashboard with Wilson intervals on every pass rate, revision
  strip with kept, dropped, and capped verdicts, run detail with
  per-attempt grades, playbook diffs, settings with token caps,
  run and account export, typed-DELETE account removal.
- Python/FastAPI worker with lease-based queue claims, token caps
  (60k run, 120k iteration, 200k day), one pinned Groq model for
  solver and reflector, stub LLM for key-free local runs.
- Supabase schema: 12 tables, RLS everywhere, minimal grants,
  private transcript and test-body buckets, seed with 12 authored
  demo tasks (4 train, 4 val, 4 test) and baseline playbook v0.
- Landing with honest empty state until a demo run exists, docs,
  terms, privacy, OG image, robots, and sitemap.
- Known limits: E2B sandbox adapter is a stub pending a key to
  verify against, local subprocess sandbox in the meantime. The
  60-task HumanEval import is a deploy-time step.
