# Loop Lab

Run an agent, grade it, rewrite its playbook from the failures, and
prove the next run is better.

Most "self-improving agent" demos show a before number and an after
number and ask you to trust the gap. Loop Lab is built the other way:
measure the baseline noise first, keep a held-out test set that runs
once at the end, and only keep a playbook revision when its gain
beats the noise. Every pass rate on every screen ships with its
Wilson interval. A bare percentage is treated as a bug.

## Status, honestly

Launchable, not launched. The app, worker, schema, and seed are
built and tested locally. It is not deployed yet, and no real demo
run has completed, so there are no improvement numbers to print.
The landing page says exactly that until a real run exists.

Known limits in v1:

- The seeded task set is 12 authored demo tasks (4 train, 4 val,
  4 test), not the 60-task HumanEval subset in the plan. Importing
  the full set is a deploy-time step. Intervals at n=4 are wide,
  and the UI shows them wide.
- The E2B sandbox adapter is a typed stub until a key exists to
  verify it against. Grading currently runs in the local subprocess
  sandbox on the worker host.
- One account, magic-link sign-in, no sign-up. The public demo run
  is the surface for everyone else.

## How the loop works

1. **Run.** The agent attempts each task with the current playbook.
2. **Grade.** Hidden tests grade every attempt. Pass or fail, no
   partial credit. Test bodies live in a private storage bucket and
   never enter a prompt.
3. **Reflect.** Failures cluster into lessons. The reflector sees
   train and val only, through an allow-list: task text, transcript,
   failing test names, error output.
4. **Curate.** One delta joins the playbook. Nothing else changes.
5. **Replay.** The same tasks run again. A revision is kept only if
   the paired gain on val beats the measured noise and neither time
   nor tokens regress. Kept, dropped, and capped are all first-class
   verdicts, shown either way.

One pinned model runs the whole series (Groq `openai/gpt-oss-120b`,
free tier) for both solver and reflector. Mixing models mid-series
would make a pass-rate gain meaningless, so the config refuses to
make it easy. Caps are tokens, not dollars: 60k per run, 120k per
iteration, 200k per day.

## Quickstart (under 5 minutes, no keys)

```bash
git clone https://github.com/abdullah129026/loop-lab.git
cd loop-lab
npm install
npm run dev
```

Open http://localhost:3000. Without Supabase env vars the landing,
docs, terms, and privacy render, the demo table shows its honest
empty state, and the API fails closed with 503 instead of crashing.
That is the no-keys path working as designed.

Checks, also key-free:

```bash
npm test                                   # dashboard logic, 20 tests
python3 -m unittest discover -s worker/tests -v   # worker, 19 tests
npm run lint
node scripts/seed.mjs --dry-run            # prints the seed plan
```

Worker on its own, stub LLM, no database:

```bash
pip install -r worker/requirements.txt
LLM_STUB=1 WORKER_SECRET=dev uvicorn worker.app:app --port 8000
curl localhost:8000/health
```

## Full setup

The real thing needs three free-tier pieces: Supabase (Postgres,
auth, storage), Vercel (the Next.js app), and Render (the Python
worker), plus a free Groq API key. [DEPLOY.md](DEPLOY.md) is the
click-by-click guide, including the env vars per host, the Supabase
site-URL audit before first sign-in, uptime monitors, backups, and
the rollback plan. [.env.example](.env.example) documents every
variable; the names match what the code reads.

## Reproducing a number

Every run stamps its config: model, temperature, seed, task set
version and content hash, playbook version and hash. A run exports
as JSON or CSV with that provenance attached, and the account
exports everything it owns as one JSON file from Settings. If a
number on the landing cannot be traced to a run export, it should
not be on the landing.

## Stack

- Next.js 16 (App Router, plain JavaScript) + shadcn/ui + Tailwind 4
  on Vercel. Inter for UI, JetBrains Mono for code and hashes.
- Python/FastAPI worker on Render free. It claims queued runs from
  Postgres with a lease, so a sleeping or restarted worker resumes
  at the next ungraded task instead of losing the run.
- Supabase Postgres + Auth (magic link) + private storage buckets
  for transcripts and test bodies. RLS on every table, minimal
  grants, service role does the writes.

## Docs map

- [PLAN.md](PLAN.md): research, PRD-lite, architecture, risk
  register, launch plan.
- [DESIGN.md](DESIGN.md): design language and tokens as law.
- [DESIGN-COPY.md](DESIGN-COPY.md): every screen specced before it
  was built.
- [BACKEND.md](BACKEND.md): schema, caps, API contract, auth.
- [worker/README.md](worker/README.md): worker env, sandbox note,
  Render notes.
- [DEPLOY.md](DEPLOY.md): deploy steps, monitors, backups, rollback.
- [QA.md](QA.md): what was verified each phase, and what still is
  not.
- [CHANGELOG.md](CHANGELOG.md): versions and what changed.
