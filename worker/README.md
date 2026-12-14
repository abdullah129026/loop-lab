# Loop Lab worker

Python/FastAPI loop engine. It claims one queued iteration or run per
tick from Supabase, solves tasks in a sandbox, grades by test
execution, and runs the reflect/curate/replay loop. The Next.js app
never calls the LLM and never runs agent code; this service does both.

## Run locally

```bash
pip install -r worker/requirements.txt
LLM_STUB=1 WORKER_SECRET=dev uvicorn worker.app:app --port 8000
curl localhost:8000/health
curl -X POST -H "Authorization: Bearer dev" localhost:8000/tick
```

Run from the repo root: `worker` is a package and imports are relative.

Tests need no installs (stdlib unittest, no fastapi import):

```bash
python3 -m unittest discover -s worker/tests -v
```

## Env

| Var | Default | Notes |
|---|---|---|
| `SUPABASE_URL` | none | project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | none | worker only, never in the Next.js app |
| `WORKER_SECRET` | none | bearer for `POST /tick`; unset means tick returns 503 |
| `GROQ_API_KEY` | none | no key means the deterministic stub LLM answers |
| `LLM_BASE_URL` | `https://api.groq.com/openai/v1` | OpenAI-compatible base |
| `LLM_MODEL` | `openai/gpt-oss-120b` | solver and reflector/curator |
| `SOLVER_MODEL`, `SOLVER_BASE_URL`, `SOLVER_API_KEY` | inherit | per-role overrides |
| `REFLECTOR_MODEL`, `REFLECTOR_BASE_URL`, `REFLECTOR_API_KEY` | inherit | curator shares reflector config |
| `LLM_STUB` | off | `1` forces the stub even with a key |
| `LLM_TEMPERATURE` | `0.2` | fixed for baseline comparability |
| `E2B_API_KEY` | none | see sandbox note below |
| `SANDBOX` | `auto` | `auto`, `local`, or `e2b` |
| `ATTEMPT_TOKEN_CAP` | `8000` | per attempt; also 10 steps, 300s |
| `RUN_TOKEN_CAP` | `60000` | per run |
| `ITERATION_TOKEN_CAP` | `120000` | per iteration |
| `DAY_TOKEN_CAP` | `200000` | Groq free tier daily budget |
| `LEASE_SECONDS` | `600` | queue lease, heartbeated per task |

Cost is tokens: the provider is free tier, so `cost_usd` stays 0 and
the promotion rule compares token counts.

## Sandbox note

`SANDBOX=auto` picks E2B when `E2B_API_KEY` is set, else the local
subprocess runner. The E2B adapter is a typed stub
(`E2BNotReady`) until a key exists to verify the HTTPS sandbox flow
against. Until then, set `SANDBOX=local` explicitly if a key is
present. The local runner uses a temp dir, stripped env, resource
limits, and a hard timeout, but it has no network namespace: it is
for stub and demo runs on a trusted host, not for hostile code at
scale.

## Schema contract the worker assumes

From PLAN 0.3 and DESIGN-COPY 16, plus these points the schema side
must match:

- `runs` and `iterations` carry lease columns (`lease_id`,
  `locked_by`, `locked_until`, `heartbeat_at`). Optional RPCs
  `claim_run(p_worker_id, p_lease_seconds)` and
  `claim_iteration(...)` may replace the conditional-PATCH claim.
- `iterations`: `id`, `based_on_run_id`, `status`
  (queued/running/done/failed/capped), `halt_reason`, `tokens_used`,
  lease columns, `created_at`. `step` is written when present.
- `tasks`: `prompt`, `split`, `canary`, plus test bodies for the
  grader only, either `test_code` on the row or `test_ref` pointing
  into the `test-bodies` storage bucket. `entry_point` names the
  candidate function for HumanEval-style `check(candidate)` tests.
- `revisions.status` should allow `pending` (awaiting val replay).
  If the check constraint only allows kept/dropped, the worker falls
  back to `dropped` with `drop_reason = "awaiting replay"`, which
  the promotion step still recognizes.
- `runs.revision_id` and `revisions.canary_hit` are written when
  present and skipped when the columns do not exist.
- Transcripts upload to the `transcripts` storage bucket;
  `attempts.transcript_ref` stores `transcripts/<run>/<task>.json`.
- A `budgets` row with `scope = day` is the day meter. Without one,
  the worker sums today's runs, so the day cap still holds.

Test bodies never enter solver, reflector, or curator messages. The
reflector allow-list is task text, transcript, failing test names,
and error output, enforced in `loop._allow_listed_failures`. Sandbox
excerpts have test source lines stripped before they can reach a
prompt or the database.

## Render deploy

- New Web Service, Docker runtime, root directory = repo root,
  Dockerfile path = `worker/Dockerfile`.
- Free tier is fine: one worker process, sequential attempts.
- Set the env vars above. `PORT` is provided by Render.
- Free services spin down after idle time. Point UptimeRobot (or a
  Vercel cron) at `GET /health` to keep it warm, and at
  `POST /tick` with the bearer secret to drive the queue. A tick
  processes one job, so ping on an interval shorter than a run.
- If Render kills the process mid-run, the lease expires and the
  next tick reclaims the job and resumes at the next ungraded task.
