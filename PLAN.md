# Loop Lab — PLAN.md (phase-0)

Status: phase-0 done 2026-12-04, gate awaiting Abdullah's approval.
Repo: abdullah129026/loop-lab. Brief approved 2026-12-03.
Deadline: Fri 2026-12-11.

One line: run an agent, grade it, rewrite its playbook from the
failures, and prove the next run is better.

## 0.0 Research sprints

Five roles reported in parallel on 2026-12-04. Findings are dated
snapshots; free-tier numbers change fast, re-check at build time.
The base research note is
`files/self-improving-loops-research.md` (2026-11-25).

### Product / eval design

1. A code-task set needs two test lists per task. SWE-bench grades
   each task with FAIL_TO_PASS tests (must flip from failing to
   passing) plus PASS_TO_PASS tests (must keep passing, to catch
   regressions). Only 2,294 tasks survived from about 90,000 pull
   requests, and building the 500-task Verified subset meant
   filtering out 68.3% of screened samples. Writing tasks is mostly
   rejecting tasks: a task enters a set only when its tests fail
   before the fix, pass after it, and the surrounding suite still
   passes.
   Source: https://rillor.com/insights/evaluation-sets-for-agents/report
2. Test-based ground truth is less trustworthy than it looks, so
   audit it before trusting a pass rate. OpenAI's audit found 59.4%
   of 138 hard SWE-bench Verified tasks had flawed tests that
   rejected functionally correct solutions, and a separate study
   found 7.8% of patches counted as correct while failing the
   developer-written test suite, inflating reported resolution rates
   by 6.2 points. The common failure is overspecified tests: they
   check details the task never states, like exact error-message
   wording. Each task's tests need a check that a second, different
   correct solution also passes, or the Reflector will learn lessons
   from grading errors, not agent errors.
   Sources: https://epoch.ai/benchmarks/swe-bench-verified/review and
   https://arxiv.org/html/2503.15223v1
3. Small sets cannot detect small gains, so size the sets to the
   improvement you claim. At an 80% pass rate, about 246 independent
   tasks give a 95% interval of plus or minus 5 points, and 683 give
   plus or minus 3. A simulation found a 100-task eval lets a truly
   3-point-better system tie or lose one run in three, and catching
   a 3-point gap reliably needs about 2,700 tasks unpaired, or about
   1,350 paired. The honest move for a one-week build is to run both
   playbook revisions on the same tasks and compare per-task
   differences (paired comparison), which removes the variance both
   versions share, and to report the interval next to every pass
   rate.
   Sources: https://slancha.ai/how-many-examples-llm-eval and
   https://devplace.net/news/6afba97e1ebe-is-your-eval-too-small
4. The grader must record more than pass/fail, or the Reflector has
   nothing to analyse. Grade three layers: the outcome (did the
   tests pass), the trajectory (which tools were called, with what
   arguments, and whether any forbidden action happened), and the
   cost (time and tokens per run). Anthropic's guidance, echoed in
   practitioner guides, is to start from 20 to 50 tasks drawn from
   real failures, read the traces, and group failures into types
   (wrong tool, gave up early, missed instruction) before writing
   any grader. Each graded run should store the failing test names
   and assertion messages, the step where the run first went wrong,
   step count, and token cost, so the Curator's delta updates target
   real failure clusters instead of a bare pass rate.
   Sources: https://www.scien.cx/2026/11/11/how-to-evaluate-ai-agents-a-practical-guide/
   and https://lewisialabs.com/blog/evaluating-agents/
5. "Held out, touched once" means the test set is locked until the
   final run, and the split ratio follows set size. The standard
   split is roughly 60/20/20 or 70/15/15 for train/validation/test,
   but the ratio matters less than the discipline: the validation
   set absorbs all iteration and model selection, and the test set
   is opened exactly once at the end. Every time you look at test
   scores and change something in response, a little of that set
   leaks into your decisions, and after many rounds the test score
   is optimistic and stops predicting real performance. Train tasks
   feed the Reflector, val tasks pick which playbook revision ships,
   and the held-out test set runs exactly once, on the final
   promoted revision, and the number stands even if it is worse
   than train/val. Its contents and scores stay hidden from the
   Curator until that run.
   Source: https://university.kurz.fyi/computer-science/ai-theory/machine-learning/training-test-and-validation-splits

### Architecture / platform

1. Worker hosting: Render sleeps, Fly.io is the best free fit,
   Vercel cannot run the loop. Render free web services spin down
   after 15 minutes without traffic and take about a minute to wake,
   with 512 MB RAM and 750 free instance hours per workspace per
   month. Railway free gives only $1 of usage credit a month and
   sleeps after 5 to 10 idle minutes, so it cannot hold a worker.
   Fly.io relaunched a Free plan on 23 Nov 2026: $1 one-time credit
   without a card, or $5 of usage every month once a card is added,
   covering up to 3 Machines, and a 256 MB shared-CPU Machine costs
   $2.19 a month always on, so one worker fits inside the $5.
   Hugging Face Spaces looks generous (free CPU Basic, 2 vCPU,
   16 GB, sleeps only after 48 hours) but creating a Docker Space
   now needs PRO at $9 a month, so it is not free for a FastAPI
   worker. Vercel Hobby caps every function at 300 seconds, so the
   loop engine cannot live there; the Next.js app should only
   enqueue a run and poll its status. Recommendation: Fly.io for
   the worker, with the Next.js route returning 202 and the
   dashboard polling a Supabase-backed status row.
   Sources: https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026,
   https://docs.fly.io/about/free-plan,
   https://fastero.com/blog/hugging-face-spaces,
   https://encore.dev/articles/vercel-function-timeout
2. Sandboxing: subprocess is not a sandbox; E2B is the realistic
   free option, hardened Docker is the fallback. Bare `subprocess`
   or `exec()` gives no isolation at all, and a plain Docker
   container still shares the host kernel, so agent-generated code
   must be treated as hostile. A hardened container needs
   `--network=none`, `--read-only`, `--cap-drop=ALL`, `--user`
   non-root, `--pids-limit`, and memory and CPU caps, or gVisor
   (`--runtime=runsc`) for a stronger boundary. E2B gives real
   Firecracker microVMs through an API: Hobby is free with a
   one-time $100 usage credit, sessions capped at 1 hour, and 10
   concurrent sandboxes (cut from 20 in Nov 2026). E2B fits a
   one-week build because there is no Docker host to run, and the
   $100 credit covers roughly 600 default sandbox-hours. If E2B is
   skipped, the fallback is a locked-down Docker container on the
   Fly.io worker, never a bare subprocess on the same host as the
   app.
   Sources: https://www.softwaresecurity.com/domains/ai-emerging/agent-security/agent-code-sandboxing/,
   https://dev.to/aiagentengineering/how-to-sandbox-ai-agents-in-2026-firecracker-gvisor-runtimes-isolation-strategies-14pk,
   https://efreedirectory.com/e2b-hobby-concurrent-sandboxes/
3. Queue and resumability: Supabase as the queue with SKIP LOCKED
   claims and leases. Jobs belong in a Postgres table, claimed with
   `SELECT ... FOR UPDATE SKIP LOCKED` so concurrent workers never
   take the same job. Each claim sets a lease (`locked_until`, a few
   minutes out) and a `lease_id`; a crashed or sleeping worker's
   jobs come back when the lease expires, and a stale worker cannot
   mark another worker's run done because the completion update
   must match its own lease. The worker must heartbeat (extend the
   lease) while a long eval step runs, and every handler must be
   idempotent because a job can run twice after a crash. Progress
   per task (attempt, test result, tokens used) goes in the same row
   or a child table, so a restarted worker resumes at the next
   ungraded task instead of restarting the run. This matters because
   the free worker will sleep or restart; the queue, not the
   process, is the source of truth.
   Sources: https://encore.dev/articles/postgres-job-queue-skip-locked,
   https://www.bigiron.cc/guides/the-postgres-as-a-message-queue-pattern-when-its-fine-when-its-not
4. LLM cost caps: providers only cap monthly spend, so per-iteration
   and per-day caps must live in the app. OpenAI hard spend limits
   apply per organization or per project, monthly, and return 429
   `organization_spend_limit_exceeded` or
   `project_spend_limit_exceeded`; enforcement is not instant, so
   spend can slightly exceed the cap. Anthropic is the same shape:
   tier caps of $500 (Start) or $1,000 (Build) per month, plus
   optional lower org and workspace limits, with a 400 on a self-set
   limit and a 429 with no retry-after on the tier cap. Neither
   provider offers a native daily cap or a per-key cap, so the loop
   must enforce its own budgets: a max token count per LLM call, a
   max token and dollar budget per iteration and per run stored in
   Supabase, checked before every call, with the run halting (not
   retrying) when the cap is hit. Provider hard limits stay as the
   last line of defense. A practical default: one OpenAI project (or
   one Anthropic workspace) per environment, with its own hard
   monthly limit, so a runaway loop cannot spend the whole account.
   Sources: https://andrew.ooo/answers/how-to-set-hard-spend-limits-on-llm-apis-2026-guide/,
   https://www.rho.co/blog/llm-api-spending-limits,
   https://www.blacdisk.com/blogs/blog/spend-limits-and-usage-monitoring-per-project
5. What breaks first at 10x/100x: LLM spend, then sandbox
   concurrency, then the queue. At 10x, LLM cost breaks first: every
   extra task and every extra revision replays the full task set, so
   token spend grows with tasks times revisions, and a single
   uncapped loop can burn a month's budget in one run. At the same
   scale, E2B Hobby's 10 concurrent sandboxes cap parallel task
   grading, and the Fly.io worker's 256 MB RAM caps how many agent
   runs can sit in memory. The Postgres queue itself is not the
   early limit: the SKIP LOCKED pattern holds roughly 1,000 to
   10,000 jobs per second, far above this workload. At 100x the
   break moves to the database: eval results, test logs, and
   playbook versions pile up in one Supabase project, and the free
   tier's row and storage limits force archiving old runs. Design
   for it now: cap tasks per run, grade tasks in bounded batches,
   and store only pass/fail plus a short failure excerpt per task,
   not full logs.
   Sources: https://www.bigiron.cc/guides/the-postgres-as-a-message-queue-pattern-when-its-fine-when-its-not,
   https://efreedirectory.com/e2b-hobby-concurrent-sandboxes/,
   https://docs.fly.io/about/free-plan

### Data integrity / experiment design

1. Baseline noise: run the unchanged system first, and only trust
   gains bigger than its spread. Run the baseline playbook 3 to 5
   times over the same train/val tasks before any loop iteration, at
   the fixed temperature, and record the spread of pass rates. In
   one worked example, an unchanged prompt scored 80.8% to 85.0%
   across five identical runs, so a 4-point "gain" was smaller than
   the noise. Loop Lab should set its promotion bar above its own
   measured spread, not above zero, and use paired comparisons on
   the same tasks (the same task before and after a revision) rather
   than comparing headline averages.
   Source: https://kindatechnical.com/building-llm-applications/statistics-for-evals-variance-confidence-intervals-and-significance.html
2. Leak prevention: the Reflector and Curator must never see
   expected answers, and the audit must be mechanical, not a
   promise. Split the data so the Reflector/Curator only ever
   receive train and validation failures: task text, agent
   transcript, failing test names, and error output, never the test
   body or expected output. Keep the held-out test set in a separate
   store the loop code cannot read, and run a canary check: plant a
   unique random string in every test file and grep the playbook and
   all loop prompts for it after each revision. Every prompt or
   playbook change that was kept because it scored better on an
   eval is also a leak in slow motion, so the train/val sets must be
   refreshed once the loop has fitted to their quirks.
   Source: https://kindatechnical.com/testing-non-deterministic-systems/versioning-and-maintaining-eval-datasets.html
3. Grader reliability: test execution is the verdict, an LLM judge
   is only for what tests cannot see. For code tasks, run the code
   against hidden tests and let pass/fail be the ground truth; an
   LLM judge evaluates plausibility, and model-written code is very
   good at looking plausible while being wrong. Use a judge only
   for things with no test (explanation quality, whether the agent
   answered the question asked), and calibrate it first against
   human labels, checking inter-rater agreement. If a failure is
   ambiguous, the fix is a better test or a tighter rubric, not a
   second judge vote, and judge verdicts should be re-run on the
   same transcripts to measure the judge's own variance.
   Source: https://www.pandastack.ai/blog/llm-as-judge-code-execution-evals-sandbox/
4. Small task sets: with n=5 held-out, almost no result is a real
   improvement. A Wilson 95% interval for 3/5 is 23% to 88%, and for
   4/5 it is 38% to 96%, so moving from 3/5 to 4/5 proves nothing on
   its own. Even at n=25, 15/25 gives 41% to 77% and 18/25 gives 52%
   to 86%, so the intervals overlap heavily. Honest reporting for
   Loop Lab: show the interval next to every pass rate, call the
   held-out result directional only, and let the train/val sets
   (n=25 each) carry the promotion decision while the test set
   confirms direction.
   Source: https://ickma2311.github.io/ML/NLP/cmu-advanced-nlp-lecture-13-evaluation.html
5. Versioning: a revision is only reproducible if everything that
   can change is pinned. Record per revision: the full playbook text
   (or its diff), the task-set version and split, the model name and
   exact version, temperature and seed, the generator/reflector/
   curator prompts, and the tool and dependency versions. A baseline
   that cannot be re-run is the most common failure in agent evals:
   a silent model or dataset change makes last week's number
   unreproducible. Store each revision as an immutable record with
   a content hash of the playbook plus the config, so any reported
   pass rate can be traced back to exactly what ran.
   Source: https://www.skillveris.com/blog/agent-eval-scores-swing-between-runs

### Security

1. Agent-generated code is untrusted code, so it needs a real
   sandbox, not just a container. A plain Docker container shares
   the host kernel, and kernel bugs have allowed escapes (for
   example CVE-2023-0386 in OverlayFS). The minimum for v1 is one
   fresh container per run with no network egress, no host mounts,
   no credentials inside, and hard CPU, memory, and wall-clock
   limits, destroyed after the run. gVisor or a Firecracker microVM
   is the upgrade path when runs go multi-tenant or internet-facing.
   Source: https://nhimg.org/ai-agent-sandboxing-and-code-execution-guide?utm_source=nhimg&utm_medium=NHIGlossary
2. Prompt injection is the top LLM risk, and in Loop Lab it arrives
   through task content. Task text, test files, code comments,
   docstrings, and grader notes are all untrusted input that the
   agent and Reflector will read. OWASP states no method is
   confirmed to fully prevent injection, so the v1 mitigations are
   structural: keep task content clearly delimited as data, never
   let it authorize new tools or network calls, and let the sandbox
   plus least privilege carry the risk when an injection lands. The
   Curator must also treat playbook lessons derived from injected
   content as untrusted until a replay on held-out tasks confirms
   them.
   Source: https://www.prompt-injection.net/attacks/indirect-prompt-injection/source-code-prompt-injection
3. LLM API keys and the Supabase service role key stay server-only;
   v1 uses one shared key, not per-user keys. In Next.js, any
   `NEXT_PUBLIC_` variable is inlined into browser JavaScript, so
   the LLM key and the service role key must never carry that
   prefix and must only be read in server code or the FastAPI
   worker. The worker authenticates to the dashboard API with its
   own short-lived bearer secret, separate from the LLM key.
   Per-user keys are deferred: they add key storage, per-user
   billing, and rotation work that does not fit a one-week build.
   Source: https://finalbosscheck.com/guides/secure-nextjs-v0-environment-variables
4. Run transcripts leak secrets, and scanners catch only about half
   of them. Agent logs routinely capture `.env` reads, `curl -v`
   output, and tokens pasted into tool calls. A measured benchmark
   found gitleaks with default rules flagged only 53% of planted
   secrets in stored transcripts, and exact-value redaction caught
   42%. For v1, redact known secret values at write time before any
   transcript row is stored, run gitleaks over stored transcripts
   before a run page is shared, and never make a run public by
   default. Anything that reaches a public run page or share link is
   already burned if it contains a secret.
   Source: https://blogs.lamplitlabs.com/posts/ai-security-secrets-in-agent-logs-measured/
5. OWASP LLM10 (Unbounded Consumption) is the cost-abuse risk, and
   it needs hard caps, not just auth. Every run creation must
   require a signed-in user, enforce a per-user daily run quota, cap
   tokens and wall-clock time per attempt, and set a provider-side
   spending limit. The dashboard API must also validate every input,
   return one consistent error shape, and never trust model output
   in a shell, SQL string, or file path (OWASP LLM05, Improper
   Output Handling).
   Source: https://www.promptfoo.dev/docs/red-team/owasp-llm-top-10/

### Marketing / launch / portfolio positioning

1. Hiring managers trust a case study with measured results, not a
   feature list. Recruiters scan a portfolio in about 30 seconds
   and look for a live demo, a clear problem statement, and a
   measurable outcome, in that order. For an AI project
   specifically, the part most portfolios skip is the evaluation: a
   small test set, metrics that match the task, and results reported
   honestly, including where the system fails. Loop Lab should lead
   with its held-out test numbers and its failure cases, not with
   the loop architecture.
   Source: https://blog.bloomhq.ai/ai-enhanced-portfolio-demos-for-hiring-managers/
2. The best eval-tool landing pages lead with method and
   reproducibility, not claims. Braintrust frames every eval as data
   plus task plus scorers, versions datasets and prompts so each
   experiment pins to an exact version, and runs the same dataset
   across models to compare quality, cost, and latency side by side.
   Promptfoo does the same job open source and CLI-first: tests in
   YAML, a side-by-side comparison matrix, and timestamped reports
   kept as artifacts. Loop Lab's landing page should copy that
   pattern: the method above the fold, one real run table, and a
   shareable run link that shows the exact task set and playbook
   version.
   Sources: https://www.braintrust.dev/articles/how-to-eval and
   https://github.com/promptfoo/promptfoo
3. Track the loop, not pageviews. The events that prove someone
   understood Loop Lab are the ones that follow the loop itself: run
   viewed, run replayed, playbook diff opened, held-out result
   compared against train/val, and shareable run link copied.
   PostHog's own guidance is to name events as object plus verb,
   keep the name stable, and put the detail in properties, since
   renaming an event later splits its history in two. The activation
   event for this product is a visitor opening a completed run and
   comparing two revisions, not signing up.
   Sources: https://www.launchweek.ai/convert/analytics-setup and
   https://dealpuffin.com/blog/general/how-to-set-up-product-analytics-events-for-a-new-saas/
4. Launch where devs can try it, with a guest path and no signup
   wall. Show HN only works for something people can play with right
   away, and a hosted app that requires signup gets less feedback,
   so Loop Lab needs a public demo run visible without an account
   before launch day. The launch order that fits this project: Show
   HN with a plain title and a first comment that says what is still
   rough, a DEV write-up of the build, and a DevHunt listing for dev
   tools. The author has to stay in the Show HN thread all day and
   answer every technical question.
   Sources: https://www.studio1hq.com/blog/how-to-launch-on-hacker-news-show-hn
   and https://saascity.io/where-to-promote-open-source-projects
5. A null result reads as rigor if the test was capable of finding
   something. A null result is only informative when the design
   could have detected an effect worth detecting, so Loop Lab should
   state in advance the smallest improvement that would count, then
   report the interval around the result instead of just saying
   nothing changed. Report what was predicted and what was found,
   keep planned analysis separate from exploratory analysis done
   after seeing the result, and rule out the boring explanations
   first (broken task set, bad grading, too few tasks). Framed that
   way, "the loop did not improve pass rate on held-out tasks" is a
   finding about the playbook, not a failed project.
   Sources: https://www.sabeonline.org/writing/unexpected-results/
   and https://blog.pacr.co/blog/publishing-negative-results-where-and-how

## 0.1 PRD-lite

### Problem

Agent builders claim their agent improves itself, and almost nobody
can prove it. The usual demo shows one cherry-picked before/after
pair, no held-out set, no noise measurement, no cost accounting. The
claim is untestable, so it is worthless. Abdullah's pain is concrete:
he builds agents every week in this program, and he has no honest
way to say whether a change to an agent made it better.

### Primary user

Abdullah first. He runs the loop, watches the numbers, and demos it
in interviews. Success for him looks like this: he can open the
dashboard, point at a held-out number with an interval next to it,
and say "the playbook went from X to Y on tasks the loop never saw,
it cost Z, and here is the exact revision that did it." Portfolio
audience second: a hiring manager who spends 30 seconds on the
landing page and leaves believing the builder knows how evals work.

### MVP success criteria (measurable)

1. The loop protocol completes end to end without human help: 3
   baseline runs on train/val, at least 2 loop iterations attempted,
   and the held-out test set run exactly once at the end, on the
   final promoted revision, all inside the daily token cap.
   Kept-revision count is recorded as a result, not a gate: zero
   kept revisions is a valid outcome, not a failed MVP. Every kept
   revision met the promotion rule, including no regression on time
   or cost.
2. Every pass rate on the dashboard carries its Wilson 95%
   interval, and the promotion decision (kept or dropped) is
   recorded with the measured noise next to it. No bare percentages
   anywhere on a results screen or in launch copy (README, DEV
   write-up, Show HN comment).
3. The public demo run is viewable without signing in, and it shows
   the task set version, the playbook revision hash, the model and
   temperature, and the full per-task table. A stranger can verify
   the headline number from the table alone.

### Scope IN

- Eval task set with train/val/test split, versioned, with
  FAIL_TO_PASS and PASS_TO_PASS tests per task.
- Agent runner: a small tool-calling agent (read task, write code,
  run tests, iterate) that executes in a sandbox.
- Grader: test execution as the verdict, plus trajectory and cost
  recorded per attempt (failing test names, first-wrong step, step
  count, tokens, time).
- Reflector/Curator loop: failure clustering, delta-only playbook
  updates, leak check (canary grep) after each revision.
- Revision store and replay: immutable revisions with content hash,
  paired replay on the same tasks, promotion rule enforced in code.
- Baseline noise measurement: 3 baseline runs before iteration 1.
- Dashboard: pass rate per revision with intervals, split view,
  cost and time per run, playbook diffs.
- Token and dollar caps per iteration, per run, per day; provider
  hard limit as the last line.
- Public demo run, no sign-in required. Signed-in run creation only.

### Scope OUT (binding)

- Monetization and billing of any kind. No Paddle, no Stripe.
- Per-user LLM keys. One shared key in v1.
- Skill-library loop (framing B) and task-synthesis loop
  (framing C). Framing A only.
- Multi-model comparison. One pinned model in v1.
- LLM-as-judge grading. Test execution only; a judge is a
  post-launch item, and only for things tests cannot see.
- Shadow/promote to live traffic. There is no live traffic; the
  loop runs on the fixed task set.
- GitHub App, private repos, mobile app, teams and orgs.
- Task authoring UI. Tasks ship as a versioned seed file; adding
  tasks is a code change in v1.
- Run deletion. Runs can be exported; deleting a run is out in v1.
- Notifications when a run finishes. The dashboard polls; there is
  no push or email signal in v1.
- Hand-editing the playbook. A hand edit is out in v1; revisions
  come only from the Curator, as new immutable rows.

## 0.2 Foresight

Unstated-but-coming requirements, one line each on why.

BAKE IN NOW:

1. Task set versioning (content hash per set): a pass rate is
   meaningless without knowing which tasks it ran on.
2. Playbook revision immutability (hash + full text stored): a
   reported number must trace back to exactly what ran.
3. Paired replay (same tasks for baseline and revision): the only
   honest comparison on a small set.
4. Wilson intervals next to every pass rate: small sets lie without
   them.
5. Canary strings in test files, grepped after each revision: the
   leak check has to be mechanical, from day one.
6. Hard token/dollar caps checked before every LLM call: one
   uncapped loop can burn a month of budget in one run.
7. Sandbox per attempt, no network, destroyed after the run:
   agent-written code is hostile input.
8. Separate store for the test set that the loop code cannot read:
   a leak by construction is worse than a leak by accident.
9. Per-attempt cost and time recorded: the promotion rule needs all
   three metrics, and they cannot be reconstructed later.
10. Public demo run with a stable link: the landing page needs real
    numbers before launch day, and Show HN needs something to play
    with.

DESIGN HOOKS (build so it fits later, do not build it now):

11. LLM-as-judge as a separate grader module behind the same grade
    interface: v1 grades by tests only, but the interface should
    accept a judge later.
12. Per-user API keys as a nullable column on `profiles`, not a
    schema redesign: the shared-key v1 must not block it.
13. A second agent backend (different model or tool set) behind the
    same runner interface: multi-model comparison is one interface
    away, not a rewrite.

EXPLICITLY DEFERRED:

14. Skill library and task synthesis (framings B and C): different
    products, not v1 features.
15. Private repos and a GitHub App: public task sets only in v1.

## 0.3 System architecture

### Diagram

```
visitor ──> Next.js dashboard (Vercel) ──> Supabase Postgres + Auth
                │ 202 enqueue / poll            ▲
                │                               │ results, grades,
                ▼                               │ revisions, caps
          FastAPI worker (Fly.io) ──> E2B sandbox (per attempt)
                │                               │ run code, run tests
                └──> LLM provider API (one pinned model)
```

The Next.js app never calls the LLM and never runs agent code. It
enqueues runs, serves the dashboard, and enforces who can create a
run. The worker owns the loop: claim a job, run the agent, grade,
reflect, curate, write results back. Supabase is the queue, the
record, and the source of truth. If the worker sleeps or restarts,
the lease expires and the job is re-claimed; progress is per task,
so a restarted worker resumes at the next ungraded task.

### Data model

- `task_sets` (id, version, content_hash, split counts, source,
  created_at). One row per versioned set.
- `tasks` (id, task_set_id, split train/val/test, title, prompt,
  test_code_hash, reference_solution_hash, canary, created_at).
  HumanEval-style tasks: one standalone function plus one test
  file per task, so there is a single test list per task and no
  PASS_TO_PASS set. Test bodies live in the seed file and in the
  sandbox only; the loop code never reads the test set rows.
- `playbooks` (id, version, full_text, content_hash, parent_id,
  created_at). Immutable; a revision is a new row.
- `revisions` (id, playbook_id, delta_text, based_on_run_id,
  status kept/dropped, drop_reason, noise_at_decision, gain,
  intervals, leak_check_passed, run_config jsonb, created_at).
  `run_config` holds the model name and exact version, temperature,
  seed, generator/reflector/curator prompt hashes, and tool
  versions, so a revision is reproducible from its row alone.
- `runs` (id, playbook_id, task_set_id, split, status
  queued/running/done/failed/capped, halt_reason, is_public
  boolean default false, model, model_version, temperature, seed,
  locked_until, lease_id, locked_by, heartbeat_at, pass_rate,
  wilson_low, wilson_high, started_at, finished_at, tokens_used,
  cost_usd, duration_s). `capped` means a token or dollar cap
  halted the run; `halt_reason` names the cap that fired. Only the
  demo run ever has `is_public` true. The lease columns are the
  queue: a worker claims a run by setting `locked_until` a few
  minutes out plus a `lease_id`, heartbeats by extending the lease
  only while attempt-level progress is being written, and a
  completion update must match its own lease. `heartbeat_at` is
  progress, not process liveness: a worker alive but stuck inside
  one call does not keep the lease.
- `attempts` (id, run_id, task_id, status running/pass/fail/error,
  failing_tests text[], failure_excerpt text, grade_reason text,
  first_wrong_step, steps, tokens_used, duration_s,
  transcript_ref, started_at, created_at). Unique constraint on
  (run_id, task_id), so a stale worker that wakes up cannot insert
  a duplicate row or double-count a task. Attempt writes must match
  the run's lease; on reclaim, orphaned `running` attempts are
  deleted and the task is re-queued. `transcript_ref` points at a
  file in the Supabase Storage bucket `transcripts`; transcripts
  are referenced, never inlined. `grade_reason` is the grader's
  one-line reason, shown on run detail.
- `reflections` (id, run_id, failure_cluster, lesson_text,
  created_at).
- `budgets` (id, scope iteration/run/day, token_cap, usd_cap,
  used_tokens, used_usd, window_start). Single user in v1, so
  budgets are global, not per user; the check reads the one row
  for its scope and window.
- `events` (id, user_id, name, properties jsonb, created_at) for
  PostHog-mirrored product events.
- `profiles` (id, email, daily_run_quota, created_at), Supabase
  Auth owns identity. Sign-up is closed in v1: only Abdullah's
  account exists, via magic link.

RLS: public read on the demo run (`is_public` true) and its
attempts only; everything else owner-scoped. Service role bypasses
RLS but not grants; every table gets explicit minimal grants to
service_role only, never GRANT ALL to anon or authenticated.

### Agent tool set (locked)

The agent gets exactly three tools: read a file, write a file, and
run the tests (pytest, one command, no arguments the agent picks).
No general shell, no network inside the sandbox, no package
install. The tool set is the security surface and the trajectory
grading: run detail shows the tool calls in order, and a call
outside this list is a grading error, not a pass. The tool set is
fixed for v1; adding a tool is a plan change, not a code tweak.

### Test-set separation (mechanism, not a promise)

The single-worker design cannot separate the test set by process,
so separation is by access and by input allow-list. Test bodies
live in a Supabase Storage bucket readable only by the service
role key; the grader fetches them per attempt, runs them in E2B,
and returns only pass/fail plus failing test names and assertion
output. The Reflector and Curator receive an allow-list only:
task text, agent transcript, failing test names, and error output,
never a test body or expected output. The canary check greps the
playbook, all loop prompts, and the transcripts for the planted
canary strings after each revision, and a hit blocks the revision.
The test split is never loaded into any worker code path except the
grader's per-attempt fetch.

### Worker auth path

The worker writes to Supabase directly with the service role key
for queue claims, results, and grades. Calls to the dashboard API
(a run status check from the Next.js side) use a separate
short-lived bearer secret, `WORKER_SECRET`, never the LLM key and
never the service role key. The LLM key is read only by the worker
process, never by the Next.js app.

### Non-functional budgets

- Dashboard pages: first paint under 2s on a cold Vercel hit,
  interactive under 3s. Run pages poll at 5s, no faster.
- One train/val replay (50 tasks) runs sequentially, one attempt at
  a time inside the worker's 256 MB RAM, and finishes in under 60
  minutes wall clock (about 60 seconds per attempt on average; the
  5-minute per-attempt cap is the worst case, not the norm).
- One attempt: max 10 agent steps, max 5 minutes wall clock, max
  8,000 tokens. Past that, the attempt fails as timeout, not as a
  hang. LLM calls carry their own timeouts, and the lease extends
  only while attempt-level progress is written.
- One train/val replay costs at most $0.50 at the pinned small
  model. That figure is a target, unverified until phase-3 pins the
  model; if the pin cannot hit it, the daily cap rises or the task
  count drops, and the change is recorded, not silently absorbed.
- Daily cap: $5 of LLM spend and 3 loop iterations per day by
  default, changeable in Settings. The run halts when a cap is hit;
  it never retries past a cap. The 3 baseline runs plus 2
  iterations plus the held-out run is 6 replays at $0.50, $3 total,
  inside one day at the target cost; if the real cost lands higher,
  the baselines span the phase-3/phase-4 boundary instead of
  squeezing into one day.
- Baseline noise: 3 runs of the baseline playbook before iteration
  1, at the fixed temperature. Promotion rule, enforced in code,
  decided on val only (train fed the Reflector, so deciding on
  train is fitting to train): a revision is kept only if its paired
  gain on val beats max(measured spread, one task), and its time
  and cost sit inside the measured baseline bands (10% tolerance or
  the measured spread, whichever is wider). All three bands are
  recorded from the same 3 baseline runs. A 0 spread promotes
  nothing on its own: the one-task floor is the minimum gain.
- Worker wake: Fly.io deploys with `--ha=false` (one machine, not
  the default two) and `auto_stop_machines=false`, so the worker
  stays awake and a queued job is claimed at once. If Render is
  picked instead, a keep-alive is mandatory: UptimeRobot pings the
  worker URL, or a Vercel cron hits it, because nothing else wakes
  a sleeping worker, and Render can also kill a long run mid-run
  on spin-down, not just delay its start. The host decision is in
  Decisions needed.
- Fly.io cost cliff: exceeding the $5 monthly credit moves the org
  to pay-as-you-go and bills the whole month from the first cent,
  not just the overage. The deploy uses one machine, no volume,
  and a usage check runs before launch. The $1 no-card credit
  expires in 7 days, so the no-card path only covers the build
  week.

### What breaks first at 10x / 100x

- 10x: LLM spend. Every extra task and every extra revision replays
  the full set, so spend grows with tasks times revisions. Then E2B
  Hobby's 10 concurrent sandboxes cap parallel grading, and the
  Fly.io worker's 256 MB RAM caps concurrent agent runs.
- 100x: the database. Eval results, transcripts, and playbook
  versions pile up in one Supabase project, and the free tier's row
  and storage limits force archiving old runs. Mitigation built in
  from v1: store pass/fail plus a short failure excerpt per task,
  not full logs; transcripts live in the `transcripts` Storage
  bucket, referenced, not inlined. The purge job (keeps the latest
  run per revision) is explicitly deferred to post-launch: v1 data
  volume is small, and a purge is a second project wearing this
  one's name if it lands in phase-3.

### Third-party exit strategies

- LLM provider: the worker calls one narrow `complete()` interface
  (prompt, max tokens, temperature, stop). Swapping OpenAI for
  Anthropic or a local model is one adapter, not a rewrite. The
  model string and temperature are config, not code.
- E2B: the sandbox is one narrow `execute(code, tests)` interface.
  The fallback is a hardened Docker container on the worker host
  (network off, read-only, no caps dropped, non-root, limits set).
  If E2B goes paid-only, the Docker fallback is already specced.
- Supabase: plain Postgres plus Auth. The schema uses no
  Supabase-only features except Auth and Storage references; a
  self-hosted Postgres plus any auth is a migration, not a rewrite.
- PostHog: analytics is a thin shim (one `capture()` call). If
  PostHog goes away, events still land in the `events` table and
  the shim becomes a no-op.
- Fly.io: the worker is a plain FastAPI app in a Dockerfile. It
  runs anywhere a container runs; Render is the fallback host.

### Architecture decision records

1. Python/FastAPI loop engine, separate from the Next.js app.
   Decided 2026-12-03 by Abdullah. The loop engine is the natural
   place for the Python/FastAPI skill gap, and a long-running eval
   loop cannot live inside Vercel's 300-second function cap. Cost:
   a second service to deploy and babysit; the worker host decision
   is still open (see Decisions needed).
2. E2B sandboxes for code execution, Docker fallback specced.
   Recommended. Agent-written code is hostile; bare subprocess is
   not a sandbox. E2B Hobby is free with a $100 one-time credit and
   needs no Docker host. If the E2B account is a problem, the
   hardened-Docker fallback is already defined.
3. Supabase Postgres as the job queue (SKIP LOCKED + leases).
   Recommended. No new dependency, no new bill. The free worker
   will sleep and restart, so the queue, not the process, must be
   the source of truth. Leases and heartbeats handle the sleep.
4. Public benchmark task subset for v1, not authored tasks.
   Recommended. Authoring 60 clean tasks with verified tests in a
   week is not realistic; a versioned subset of HumanEval (164
   Python function tasks with tests, one test file per task) ships
   on day one and is honest about possible contamination. The task
   model matches the source: one test list per task, no PASS_TO_PASS
   set. Authored original tasks are a post-launch item.
5. Test execution is the only grader in v1. No LLM judge. The
   judge evaluates plausibility, and model-written code is good at
   looking plausible while being wrong. A judge is a post-launch
   module behind the same grade interface.
6. All three metrics equal in the promotion rule. Decided
   2026-12-03 by Abdullah. A revision is kept only if its paired
   gain on val beats max(measured noise spread, one task) AND its
   time and cost sit inside the measured baseline bands (10%
   tolerance or the measured spread, whichever is wider). No single
   primary, no trading a slower run for a few points, no zero
   tolerance on noisy metrics. The rule is decided on val only.

## 0.4 Risk register

1. LLM cost runaway. Likelihood medium, impact high. One uncapped
   loop, one bad prompt, one retry storm, and a month of budget is
   gone in an hour. Mitigation: app-side caps per call, per
   iteration, per run, per day, checked before every call; run
   halts, never retries, past a cap; provider hard monthly limit
   set on a dedicated project. Owner: Abdullah (sets the provider
   limit) and the build (enforces app caps).
2. The loop does not improve anything (null result). Likelihood
   medium, impact medium. The honest outcome is still shippable:
   the launch story becomes "we ran the loop honestly and it did
   not beat noise," with the interval shown. Mitigation: state the
   smallest improvement that would count before the first run, and
   rule out the boring explanations first (broken tasks, bad
   grading, too few tasks). Owner: the build (pre-registration in
   the run record).
3. Flawed tests teach the wrong lessons. Likelihood high, impact
   high. Overspecified tests reject correct solutions, and the
   Reflector then writes playbook rules that fix grading errors,
   not agent errors. Mitigation: every task passes the verification
   script before it enters a set (reference solution passes,
   empty solution fails). The second-solution check runs on a
   sampled subset, not all 60 tasks: the script asks the pinned
   model for an alternative solution per sampled task and runs the
   tests, with Abdullah spot-checking a sample by hand. Tasks that
   fail any check are dropped. Floor: the set ships at 50 tasks
   minimum (25/15/10); below that, val shrinks first, test stays
   at 10, and the shortfall is recorded in the run record. Residual
   risk (untested tasks in the set) stays on the record. Owner: the
   build (task verification script in phase-3).
4. Test-set leak into the playbook. Likelihood medium, impact high.
   A leaked test set makes the held-out number worthless and the
   whole project dishonest. Mitigation: test set in a separate
   store the loop code cannot read; Reflector/Curator only see
   train/val failures; canary grep after every revision; train/val
   refreshed once the loop has fitted to their quirks. Owner: the
   build.
5. Sandbox escape or abuse. Likelihood low, impact high.
   Agent-written code runs arbitrary Python. Mitigation: E2B
   microVM per attempt, no network, no credentials, destroyed after
   the run; Docker fallback hardened with the full flag list; no
   secrets ever inside a sandbox. Owner: the build.
6. Worker sleep kills runs. Likelihood high on free tiers, impact
   medium. Render sleeps after 15 idle minutes; Fly.io needs a card
   for the $5 credit. Mitigation: lease-based queue with
   heartbeats tied to progress, per-task progress, resume at the
   next ungraded task; Fly.io deploys with `auto_stop_machines`
   off, and if Render is picked a keep-alive (UptimeRobot on the
   worker URL) is mandatory, because nothing else wakes a sleeping
   worker. Owner: the build, with Abdullah on the host call.
7. Demand is unvalidated. Likelihood medium, impact low. No user
   conversations were run for this project; the hypothesis test is
   itself the validation, but nobody has said they want this tool.
   Mitigation: recorded here as a risk, not assumed away; the
   launch (Show HN, DEV write-up) is the first real demand signal.
   Owner: Abdullah (post-launch conversations).
8. Secrets in transcripts. Likelihood medium, impact medium.
   Agent logs capture env reads and tokens; scanners catch about
   half of planted secrets. Mitigation: redact known secret values
   at write time, gitleaks over stored transcripts before any run
   is shared, runs private by default, public only by explicit
   choice. Owner: the build.
9. Scope creep into framings B and C. Likelihood medium, impact
   medium. A skill library or task synthesis is a second project
   wearing this one's name. Mitigation: the OUT list is binding;
   either framing needs a new brief and a new week. Owner:
   Abdullah (gatekeeper) and the build (says no in the plan).
10. Ceiling effect: the baseline passes nearly everything.
    Likelihood medium, impact high. If the pinned model has
    memorized the HumanEval subset, the baseline may pass nearly
    every task and there is no headroom to show improvement; the
    loop then reports a null result for the wrong reason.
    Mitigation, pre-registered before the baseline runs so it is
    not cherry-picking after the fact: a task enters the set only
    if the baseline fails it in at least 1 of the 3 baseline runs.
    If fewer than 50 tasks survive, the set ships short and the
    shortfall is recorded. Owner: the build.
11. The pinned model is retired or repriced mid-program.
    Likelihood low, impact medium. A silent model change makes last
    week's number unreproducible, and a price rise breaks the
    $0.50-per-replay target. Mitigation: a fallback model is pinned
    in config next to the primary; any model change writes a new
    revision row and is recorded as a config change, never silently
    absorbed. Owner: the build.
12. E2B credit runs out. Likelihood low, impact medium. The $100
    one-time Hobby credit covers roughly 600 sandbox-hours, far
    above v1 use, but there is no warning when it gets low.
    Mitigation: the worker checks remaining credit before starting
    a run and halts with a clear error when it is low; the hardened
    Docker fallback is already specced and is the recovery path.
    Owner: the build.

## 0.5 Marketing and launch plan

### Positioning

"The honest eval loop." Not "AI that improves itself" (a claim),
but "a loop you can audit" (a tool). The landing page leads with
the method and the numbers, not the architecture: what the loop
ran, what changed, what it cost, and the interval next to every
pass rate. The audience is a hiring manager who has seen ten AI
portfolios and a dev who has been burned by cherry-picked evals.

### Landing outline

1. Hero: the hypothesis in one line, then the verdict line
   ("the loop beat noise" or "no improvement found"), the promoted
   train/val gain with the measured noise next to it, and the run
   cost. The held-out number sits below as confirmation, labeled
   "directional, n=10," never as the lead. One compact headline
   table: the demo run's counts with intervals. One primary CTA:
   view the demo run.
2. How the loop works: run, grade, reflect, curate, replay, in
   five steps, each one sentence.
3. The method: train/val/test split, noise measurement, promotion
   rule, leak check. Short, no jargon wall.
4. A real run: the public demo run, embedded, with task set version
   and playbook hash visible, plus the full per-task table. A
   contamination note sits under it: the task set is a public
   benchmark subset, the model may have seen these tasks, and the
   numbers demo the loop machinery, not a claim about general
   ability.
5. Failure cases: where the loop did not help, shown plainly.
6. CTA: view the demo run.

### Analytics events plan (PostHog, free tier)

Events, object plus verb, stable names, detail in properties:
`run_viewed`, `run_replayed`, `playbook_diff_opened`,
`revision_compared` (with revision_a and revision_b properties),
`heldout_compared`, `run_link_copied`, `run_created`,
`iteration_completed`. Definitions, one line each: a run is one
playbook revision replayed on one split; an iteration is reflect
plus curate plus replay; a replay is re-running a revision on a
split. Activation is a visitor opening a completed run and
comparing two revisions, not signing up. Aggregates only, no
transcript content in event properties.

### Launch checklist

- Public demo run live and viewable without sign-in, before launch
  day.
- README written as if strangers read it: what it proves, how to
  reproduce a number, quickstart under 5 min.
- Show HN: plain title, first comment states what is still rough,
  Abdullah stays in the thread all day.
- DEV write-up of the build: the method, the null-result framing,
  the numbers.
- DevHunt listing for dev tools.
- CHANGELOG.md started at 0.1.0, Terms + Privacy written against
  the real data inventory and human-reviewed.
- UptimeRobot monitor on /api/health (free tier).

## 0.6 Delivery plan

Phase map (one phase per day, deadline Fri 2026-12-11):

- Fri Dec 4: phase-0 (this document). Gate: Abdullah approves.
- Sat Dec 5: phase-1 (design decisions). DESIGN.md. Gate.
- Sun Dec 6: phase-2 (design system). shadcn/ui + registries,
  theme first, every component in all states. Gate.
- Mon Dec 7: design-copy. DESIGN-COPY.md, every screen specced,
  long tail included. Gate.
- Tue Dec 8: phase-3 (backend). Slices in order: (1) scaffold +
  schema + RPCs + auth + .env.example; (2) task set seed + task
  verification script (FAIL_TO_PASS / second-solution sample /
  canary planting in test files at seed time); (3) worker skeleton
  + queue claim + lease + heartbeat on progress + cap enforcement
  before the first LLM call; (4) agent runner + E2B sandbox +
  grader; (5) Reflector/Curator + leak check + promotion rule;
  (6) dashboard APIs; (7) seed demo run (baseline noise, 3 runs) +
  BACKEND.md + QA.md. Fallback if the LLM or E2B keys have not
  arrived: a stub LLM adapter plus the local Docker sandbox, so
  slices 4 to 6 build and test without keys; the real demo run
  stays gated on the keys. First cut if the day runs long: the
  transcript viewer collapses to the failing-test excerpt.
- Wed Dec 9: phase-4 (frontend). Pages in blueprint order:
  landing, dashboard (with the runs list on it; there is no
  separate /runs page), run detail, playbook (with a revisions list
  showing dropped revisions with reason, gain, noise, and
  intervals), settings, login, docs, legal. Real run data only.
  Empty states named: dashboard with zero runs (CTA: run the
  baseline), run detail before the first attempt lands (skeleton
  plus live progress), playbook with baseline only (CTA: start
  iteration 1). Auth boundary: signed-out visitors get the landing
  with the embedded demo run; /dashboard, /playbook, /settings
  redirect to /login. First cut if the day runs long: docs and
  legal become static minimal pages, and the transcript viewer
  stays collapsed to the failing-test excerpt.
- Thu Dec 10: phase-5 (polish + QA). Screenshot sweep 375/768/
  1440, every screen viewed, intervals checked on every results
  screen, caps tested by forcing them. The full loop run starts
  here if it has not run yet: iterations plus the held-out run,
  so phase-6 is not the first time the loop runs end to end.
- Fri Dec 11: phase-6 (launch readiness). Deploy (Vercel +
  Supabase + worker host), demo run live, OG image, SEO, README,
  changelog, Terms + Privacy, UptimeRobot, rollback plan.
  Full loop run completes here if it did not in phase-5; fallback
  if it fails or caps out: launch with baseline-only numbers under
  the null-result framing. Export run as JSON/CSV verified working;
  account delete verified working; run deletion is out in v1.
  Pre-launch gate for the demo run: transcript redaction plus a
  gitleaks pass over stored transcripts before the run goes public.
  Deadline.

Build order inside phase-3 matters: the task set and its
verification come before the agent, and the baseline noise run
comes before the first loop iteration. A loop with no measured
baseline cannot prove anything.

What phase-3 must verify against real Postgres before counting
done: migrations run clean, grants minimal, pgcrypto pinned to
public, RLS denies anonymous writes, the queue claim never
double-claims under two workers, a killed worker's lease expires
and the job resumes at the next ungraded task.

## Decisions needed (gate)

Abdullah answers these before approval. One clear recommendation
per item.

1. Worker host: Fly.io or Render free? Recommendation: Fly.io.
   A 256 MB Machine at $2.19/mo fits the $5 monthly credit, and
   the worker stays awake, so leases and heartbeats are a safety
   net, not the normal path. It needs a card on file for the $5
   credit (no charge while under $5). Render needs no card but
   sleeps after 15 idle minutes, so every run starts with a
   ~1-minute wake and the lease logic carries the run. Pick Fly.io
   if the card is fine, Render if it is not.
2. LLM provider and key: which provider pays for the loop?
   Recommendation: OpenAI, gpt-5-mini (or the current equivalent
   small model at phase-3 pin), pinned by exact version in phase-3,
   on a dedicated project with a hard monthly limit set by Abdullah,
   and a fallback model pinned in config next to it. Needs from
   Abdullah: an API key for that project, never stored in chat or
   code, set as an env var on the worker. The alternative is
   Anthropic (Haiku class), same shape. No key, no loop: phase-3
   cannot run a real eval without it, and the demo run needs real
   spend. The $0.50-per-replay figure is a target until the pin
   verifies it.
3. Sandbox: E2B or hardened Docker? Recommendation: E2B Hobby
   (free, $100 one-time credit, no Docker host to run). Needs from
   Abdullah: an E2B account and API key. If he would rather not
   create another account, the fallback is hardened Docker on the
   worker host, already specced in 0.3.
4. Task source: public benchmark subset or authored tasks?
   Recommendation: a versioned subset of a public Python benchmark
   (HumanEval-style function tasks with tests), split train/val/
   test, with the contamination caveat stated on the landing page.
   Authored original tasks are cleaner but 60 verified tasks do not
   fit this week; they are the first post-launch item.
5. Task set size and split: recommend 60 tasks total, 25 train /
   25 val / 10 test. Val at n=25 matches the research the plan
   cites (the promotion decision rides on train/val, and val at 15
   would be weaker than the cited guidance). The test set at n=10
   is still directional only (a Wilson interval at 7/10 is roughly
   40% to 89%), so the promotion decision rides on train/val and
   the test set confirms direction. Smaller (50 total: 25/15/10)
   weakens val; larger (90 total: 50/25/15) does not fit the week.
6. Daily budget: recommend $5/day of LLM spend and 3 loop
   iterations per day as the default caps, changeable in Settings.
   A train/val replay of 50 tasks at the pinned small model targets
   $0.50, so $5 leaves room for a re-run and a mistake. The 3
   baselines plus 2 iterations plus the held-out run is 6 replays
   at $0.50, $3 total; if the real cost lands higher, the baselines
   span two days instead of squeezing into one. Say the number; the
   build enforces it.
7. Public demo run: confirm the demo run is public without sign-in.
   Recommendation: yes. Show HN and the portfolio both need
   something playable with no signup wall, and the run table is the
   proof. Runs are private by default; only the demo run is public,
   by explicit choice.

---

Gate note: phase-0 ends here. Phase-1 starts after Abdullah
approves these decisions in chat.
