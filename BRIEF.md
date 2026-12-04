# Project Brief — Loop Lab

Status: APPROVED 2026-12-03 by Abdullah. All 4 decisions decided
the same day. Phase-0 runs Fri Dec 4. Repo name confirmed:
`loop-lab`.

### Project name

Loop Lab — repo: `loop-lab` (provisional)

### One-line pitch

Run an agent, grade it, rewrite its playbook from the failures, and
prove the next run is better.

### Target users

Abdullah first: the loop runs on code tasks with tests as ground
truth, so the improvement is measured, not claimed, and he can demo
it. Portfolio audience second: hiring managers who want to see an
eval loop built honestly, with a held-out set and a measured
baseline, not a claim.

### Business model & pricing

None in v1. Portfolio project, free to use. Monetization is
explicitly deferred (OUT list). If ever monetized: Paddle as
merchant of record, Stripe does not onboard Pakistan-registered
businesses.

### Core modules/features (draft, from the research note)

1. Eval task set: fixed tasks with ground truth (tests pass or fail),
   split into train, validation, and a held-out test set touched
   once at the end.
2. Runner: executes the agent on a task set and records input, tool
   calls, answer, tokens, and time per run.
3. Grader: scores each run and writes why it passed or failed.
4. Reflector/Curator loop: analyses graded failures and merges
   lessons into a playbook as small delta updates, never a full
   rewrite.
5. Revision store + replay: every playbook revision is replayed on
   the versioned task set against a baseline whose noise was measured
   first. A revision is kept only if the gain beats the noise and no
   other metric crosses its limit.
6. Dashboard: pass rate per revision, train/val/test split, cost and
   time per run, playbook deltas.

### Must-have pages/screens (draft)

- Landing: the hypothesis in one line, how the loop works, the
  honest numbers from the latest run, CTA.
- Dashboard: pass rate per revision (chart), train/val/test split,
  cost and time per run.
- Run detail: input, tool calls, answer, grade, and the grader's
  reason.
- Playbook: current playbook plus the delta each revision added.
- Settings: per-iteration and per-day token caps, metric limits.

### Tech stack

Next.js (App Router, plain JS) + Supabase (Postgres, Auth) + Vercel,
same as projects 1-5. The loop engine runs as a Python/FastAPI
background worker (decided 2026-12-03, Abdullah's pick). (Adapted
from the blueprint template: no TypeScript, no Prisma/Neon, no
Auth.js, Abdullah must own and demo every line.)

### Launch goal

Live dashboard showing a measured before/after pass rate on a
held-out task set, by Fri 2026-12-11. (Moved from Tue Dec 8: the
brief was approved Dec 3, so the phase map runs Dec 4-11.)

### Hard constraints

Zero budget, free tiers only. Solo builder. No mobile app v1.
Quality is fixed, scope adjusts. One blueprint phase per day, Dec
4-11. Stack limited to what Abdullah knows and can explain in an
interview. Token caps per iteration and per day, or the loop eats
the budget that justified the weekly pace.

### Design direction

shadcn/ui + sub-registries (Magic UI, Aceternity UI, React Bits,
21st.dev), decided 2026-11-24. Astryx is dropped. Inter is the
typeface. Lively rule applies: rows animate in, values tick live,
status dots pulse, numbers count up, every component moves with
intent, not just the hero. No colored one-sided accent border on
any component.

### Research

`files/self-improving-loops-research.md` (drafted 2026-11-25).
Three framings mapped: A eval-driven playbook loop (recommended,
cheapest, fits a week), B skill-library loop, C self-diagnosis task
synthesis (most ambitious). Guardrails: self-correction without
ground truth can degrade answers, the coach never sees expected
answers, measure baseline noise before the experiment, hold out a
test set looked at once.

### Decisions needed (before phase-0)

1. Framing: **A — eval-driven playbook loop (decided 2026-12-03, Abdullah's pick).** It tests the core claim,
   "the loop improves the agent", with the least machinery.
2. Task domain: **code tasks with tests as ground truth (decided 2026-12-03, Abdullah's pick).** Cleanest signal: tests pass or fail.
3. What counts as improvement: **all three equal (decided 2026-12-03, Abdullah's pick).** Pass rate, time, and cost count equally, no single primary; phase-0 sets the exact rule (a revision must not regress any of the three).
4. Stack call: **Python/FastAPI loop engine (decided 2026-12-03, Abdullah's pick).** The loop engine runs as a Python/FastAPI background worker; the Next.js app stays the dashboard and API front door. The gap map says Python/FastAPI is still uncovered in projects 1-5, and the loop engine is the natural place for it. Open for phase-0: where the worker hosts (Render free tier sleeps, same reason project 3 dropped its Python worker).
