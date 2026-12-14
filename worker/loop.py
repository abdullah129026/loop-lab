"""The loop: claim a run or iteration, solve, grade, reflect, curate.

Supabase is the queue. Claims use a claim_run / claim_iteration RPC
when the schema provides one, else a conditional PATCH lease: the
update only lands while the row is still queued or its lease expired,
so two workers cannot claim the same job. Every later write matches
the lease_id, so a stale worker that wakes up cannot overwrite a
reclaimed job.

Test bodies are fetched per attempt for the grader only (task row
test_code, or test_ref in the test-bodies storage bucket). They never
enter solver, reflector, or curator messages.
"""

import hashlib
import json
import re
import time
import uuid
from datetime import datetime, timedelta, timezone

from . import grader, leak, llm, prompts, sandbox, stats
from .db import DBError

LEASE_FIELDS = ("lease_id", "locked_by", "locked_until", "heartbeat_at")


class CapExceeded(Exception):
    def __init__(self, scope, partial=None):
        super().__init__("cap exceeded: " + scope)
        self.scope = scope
        self.partial = partial or {}


def cap_reason(scope, cap):
    return "%s token cap (%s tokens)" % (scope, format(cap, ","))


def check_caps(used, caps, estimate):
    """Scope whose cap the next call would break, or None.

    Checked before every LLM call with the call's max_tokens as the
    estimate: worst case, so a call can never overshoot a cap.
    """
    for scope in ("attempt", "run", "iteration", "day"):
        if scope in caps and used.get(scope, 0) + estimate > caps[scope]:
            return scope
    return None


def apply_delta(playbook_text, delta_text):
    """Apply curator delta lines: + adds a bullet, - removes one."""
    bullets = []
    for line in (playbook_text or "").splitlines():
        line = line.strip()
        if line.startswith("- "):
            bullets.append(line[2:].strip())
        elif line and not line.startswith("#"):
            bullets.append(line)
    for line in (delta_text or "").splitlines():
        line = line.strip()
        if line.startswith("+ "):
            text = line[2:].strip()
            if text and text not in bullets:
                bullets.append(text)
        elif line.startswith("- "):
            text = line[2:].strip()
            if text in bullets:
                bullets.remove(text)
    return "\n".join("- " + b for b in bullets) + ("\n" if bullets else "")


def extract_code(text):
    match = re.search(r"```(?:python)?\s*\n(.*?)```", text or "", re.S)
    if match:
        return match.group(1).strip() + "\n"
    return (text or "").strip() + "\n"


def parse_lessons(text):
    match = re.search(r"\[.*\]", text or "", re.S)
    if match:
        try:
            items = json.loads(match.group(0))
            lessons = [{"failure_cluster": str(i.get("failure_cluster", "general")),
                        "lesson_text": str(i.get("lesson_text", ""))}
                       for i in items if isinstance(i, dict) and i.get("lesson_text")]
            if lessons:
                return lessons
        except ValueError:
            pass
    cleaned = (text or "").strip()
    return [{"failure_cluster": "general", "lesson_text": cleaned}] if cleaned else []


def _now():
    return datetime.now(timezone.utc)


def _iso(dt):
    return dt.isoformat()


# --- queue ---------------------------------------------------------------

def _claim(db, cfg, table, rpc_name):
    try:
        row = db.rpc(rpc_name, {"p_worker_id": cfg.worker_id,
                                "p_lease_seconds": cfg.lease_seconds})
        if isinstance(row, list):
            row = row[0] if row else None
        if row and row.get("id"):
            return row
        if row is not None:
            return None  # RPC exists, queue empty
    except DBError:
        pass  # no RPC in schema yet: fall through to the lease PATCH
    now = _iso(_now())
    candidates = db.select(table, {"status": "eq.queued",
                                   "order": "created_at.asc", "limit": "5"})
    candidates += db.select(table, {"status": "eq.running",
                                    "locked_until": "lt." + now,
                                    "order": "created_at.asc", "limit": "5"})
    for cand in candidates:
        lease_id = str(uuid.uuid4())
        patch = {"status": "running", "lease_id": lease_id,
                 "locked_by": cfg.worker_id,
                 "locked_until": _iso(_now() + timedelta(seconds=cfg.lease_seconds)),
                 "heartbeat_at": now}
        if table == "runs":
            patch["started_at"] = cand.get("started_at") or now
        rows = db.update(table, {
            "id": "eq." + str(cand["id"]),
            "or": "(status.eq.queued,locked_until.lt.%s)" % now,
        }, patch)
        if rows:
            return rows[0]
    return None


def _heartbeat(db, cfg, table, job):
    if not job.get("lease_id"):
        return True
    rows = db.update(table, {"id": "eq." + str(job["id"]),
                             "lease_id": "eq." + str(job["lease_id"])},
                     {"locked_until": _iso(_now() + timedelta(seconds=cfg.lease_seconds)),
                      "heartbeat_at": _iso(_now())})
    return bool(rows)


def _finish_job(db, table, job, patch):
    params = {"id": "eq." + str(job["id"])}
    if job.get("lease_id"):
        params["lease_id"] = "eq." + str(job["lease_id"])
    return bool(db.update(table, params, patch))


def _insert_maybe(db, table, row, optional=()):
    """Insert, dropping optional keys the schema may not have yet."""
    try:
        return db.insert(table, row)
    except DBError:
        if not optional:
            raise
        return db.insert(table, {k: v for k, v in row.items() if k not in optional})


def _update_maybe(db, table, params, patch, optional=()):
    try:
        return db.update(table, params, patch)
    except DBError:
        if not optional:
            raise
        return db.update(table, params,
                         {k: v for k, v in patch.items() if k not in optional})


def _day_used(db):
    """Tokens spent today: max of the budgets meter and today's runs,
    so the day cap holds even before a budgets row exists."""
    today = _now().date().isoformat()
    used = 0
    try:
        rows = db.select("budgets", {"scope": "eq.day",
                                     "window_start": "gte." + today,
                                     "order": "window_start.desc", "limit": "1"})
        if rows:
            used = int(rows[0].get("used_tokens") or 0)
    except DBError:
        pass
    try:
        runs = db.select("runs", {"started_at": "gte." + today,
                                  "select": "tokens_used"})
        used = max(used, sum(int(r.get("tokens_used") or 0) for r in runs))
    except DBError:
        pass
    return used


def _record_day_used(db, cfg, used):
    today = _now().date().isoformat()
    try:
        rows = db.update("budgets", {"scope": "eq.day",
                                     "window_start": "gte." + today},
                         {"used_tokens": used})
        if not rows:
            db.insert("budgets", {"scope": "day", "token_cap": cfg.day_token_cap,
                                  "usd_cap": 0, "used_tokens": used,
                                  "used_usd": 0, "window_start": today})
    except DBError:
        pass  # budgets row is a meter, not the enforcement path


# --- solver --------------------------------------------------------------

def solve_task(cfg, playbook_text, task, tests, used, caps):
    """One attempt: up to step_cap solver calls, tests after each write.

    used/caps carry attempt, run, and day token accounting; caps are
    checked before every call. Returns attempt fields plus transcript.
    Raises CapExceeded for run/day caps, with partial attempt fields.
    """
    started = time.monotonic()
    deadline = started + cfg.attempt_time_cap_s
    transcript = [{"tool": "read", "content": task.get("prompt", "")}]
    messages = prompts.solver_messages(playbook_text, task.get("prompt", ""))
    steps = 0
    tokens = 0
    first_wrong = None
    last_result = None
    token_capped = False

    def partial():
        graded = grader.grade(last_result, steps=steps,
                              tokens_used=cfg.attempt_token_cap if token_capped
                              else tokens,
                              elapsed_s=time.monotonic() - started,
                              step_cap=cfg.attempt_step_cap,
                              token_cap=cfg.attempt_token_cap,
                              time_cap_s=cfg.attempt_time_cap_s)
        return {**graded, "steps": steps, "tokens_used": tokens,
                "duration_s": time.monotonic() - started,
                "first_wrong_step": first_wrong, "transcript": transcript}

    while steps < cfg.attempt_step_cap:
        if time.monotonic() >= deadline:
            break
        estimate = min(cfg.per_call_max_tokens,
                       cfg.attempt_token_cap - used.get("attempt", 0))
        if estimate <= 0:
            token_capped = True
            break
        scope = check_caps(used, caps, estimate)
        if scope == "attempt":
            token_capped = True
            break
        if scope:
            raise CapExceeded(scope, partial())
        resp = llm.complete(cfg, "solver", messages, max_tokens=estimate)
        steps += 1
        tokens += resp.tokens_total
        for key in ("attempt", "run", "day"):
            if key in used:
                used[key] += resp.tokens_total
        code = extract_code(resp.text)
        transcript.append({"tool": "write", "step": steps, "content": code})
        remaining = max(1.0, deadline - time.monotonic())
        last_result = sandbox.execute(
            cfg, code, tests, timeout_s=min(60.0, remaining),
            entry_point=task.get("entry_point") or "")
        transcript.append({"tool": "run_tests", "step": steps,
                           "passed": last_result["passed"],
                           "failing_tests": last_result["failing_tests"],
                           "excerpt": last_result.get("excerpt", "")})
        if last_result["passed"]:
            break
        if first_wrong is None:
            first_wrong = steps
        if steps >= cfg.attempt_step_cap or tokens >= cfg.attempt_token_cap:
            break
        feedback = ("Tests failed. Failing tests: %s\nError output:\n%s\n"
                    "Write the full corrected file again."
                    % (", ".join(last_result["failing_tests"]) or "unknown",
                       last_result.get("excerpt") or "(none)"))
        messages = messages + [{"role": "assistant", "content": resp.text},
                               {"role": "user", "content": feedback}]
    return partial()


def _fetch_tests(db, task):
    """Grader-only fetch. The result must never reach a prompt."""
    if task.get("test_code"):
        return task["test_code"]
    if task.get("test_ref"):
        return db.storage_download("test-bodies", task["test_ref"])
    raise DBError("task %s has no test_code or test_ref" % task.get("id"))


# --- runs ----------------------------------------------------------------

def process_run(db, cfg, run):
    started = time.monotonic()
    playbooks = db.select("playbooks", {"id": "eq." + str(run["playbook_id"]),
                                       "limit": "1"})
    playbook_text = playbooks[0]["full_text"] if playbooks else ""
    tasks = db.select("tasks", {"task_set_id": "eq." + str(run["task_set_id"]),
                                "split": "eq." + run["split"],
                                "order": "created_at.asc"})
    existing = {a["task_id"]: a for a in db.select(
        "attempts", {"run_id": "eq." + str(run["id"])})}
    used = {"attempt": 0, "run": int(run.get("tokens_used") or 0),
            "day": _day_used(db)}
    caps = {"attempt": cfg.attempt_token_cap, "run": cfg.run_token_cap,
            "day": cfg.day_token_cap}
    halt = None

    for task in tasks:
        prior = existing.get(task["id"])
        if prior and prior["status"] in ("pass", "fail", "error"):
            continue  # resume: already graded before a restart
        if prior:  # orphaned running attempt from a dead lease
            db.delete("attempts", {"id": "eq." + str(prior["id"])})
        if not _heartbeat(db, cfg, "runs", run):
            return {"status": "lease_lost", "run_id": run["id"]}
        attempt = db.insert("attempts", {"run_id": run["id"],
                                         "task_id": task["id"],
                                         "status": "running"})
        used["attempt"] = 0
        try:
            tests = _fetch_tests(db, task)
            result = solve_task(cfg, playbook_text, task, tests, used, caps)
        except CapExceeded as e:
            result = e.partial
            halt = cap_reason(e.scope, caps[e.scope])
        except (llm.LLMError, sandbox.SandboxError, DBError) as e:
            result = {"status": "error", "failing_tests": [],
                      "failure_excerpt": None, "grade_reason": str(e)[:300],
                      "steps": 0, "tokens_used": 0, "duration_s": 0,
                      "first_wrong_step": None, "transcript": []}
            halt = str(e)[:300]
        transcript_ref = None
        if result.get("transcript"):
            try:
                transcript_ref = db.storage_upload(
                    "transcripts", "%s/%s.json" % (run["id"], task["id"]),
                    json.dumps(result["transcript"]))
            except DBError:
                pass  # grade stands without the transcript file
        db.update("attempts", {"id": "eq." + str(attempt["id"])}, {
            "status": result["status"],
            "failing_tests": result["failing_tests"],
            "failure_excerpt": result["failure_excerpt"],
            "grade_reason": result["grade_reason"],
            "first_wrong_step": result["first_wrong_step"],
            "steps": result["steps"],
            "tokens_used": result["tokens_used"],
            "duration_s": result["duration_s"],
            "transcript_ref": transcript_ref,
        })
        _finish_job(db, "runs", run, {"tokens_used": used["run"],
                                      "heartbeat_at": _iso(_now())})
        if halt:
            break

    attempts = db.select("attempts", {"run_id": "eq." + str(run["id"])})
    graded = [a for a in attempts if a["status"] in ("pass", "fail", "error")]
    passes = sum(1 for a in graded if a["status"] == "pass")
    low, high = stats.wilson(passes, len(graded))
    capped = bool(halt and "token cap" in halt)
    patch = {
        "status": "capped" if capped else ("failed" if halt else "done"),
        "halt_reason": halt,
        "pass_rate": passes / len(graded) if graded else None,
        "wilson_low": low, "wilson_high": high,
        "tokens_used": used["run"], "cost_usd": 0,
        "duration_s": time.monotonic() - started,
        "finished_at": _iso(_now()),
    }
    if not _finish_job(db, "runs", run, patch):
        return {"status": "lease_lost", "run_id": run["id"]}
    _record_day_used(db, cfg, used["day"])
    summary = {"status": patch["status"], "run_id": run["id"],
               "split": run["split"], "passes": passes,
               "graded": len(graded), "tokens_used": used["run"],
               "halt_reason": halt}
    if patch["status"] == "done" and run["split"] == "val":
        try:
            decision = maybe_evaluate_revision(db, cfg, {**run, **patch})
            if decision:
                summary["promotion"] = decision
        except DBError:
            pass  # decision can be retried on the next val completion
    return summary


def maybe_evaluate_revision(db, cfg, val_run):
    """Promotion decision once a revision's val replay lands."""
    revisions = [r for r in db.select(
        "revisions", {"playbook_id": "eq." + str(val_run["playbook_id"])})
        if r.get("status") in ("pending", "dropped")
        and (r.get("drop_reason") in (None, "awaiting replay"))]
    if not revisions:
        return None
    revision = revisions[0]
    playbooks = db.select("playbooks", {"id": "eq." + str(val_run["playbook_id"]),
                                       "limit": "1"})
    parent_id = playbooks[0].get("parent_id") if playbooks else None
    if not parent_id:
        return None
    baselines = [r for r in db.select(
        "runs", {"playbook_id": "eq." + str(parent_id), "split": "eq.val",
                 "status": "eq.done", "order": "finished_at.desc"})
        ][:3]
    if len(baselines) < 3:
        return None  # noise is not measured yet, deciding now would lie

    def task_results(run_id):
        rows = db.select("attempts", {"run_id": "eq." + str(run_id)})
        return {a["task_id"]: a["status"] == "pass" for a in rows}

    candidate = task_results(val_run["id"])
    task_ids = sorted(candidate)
    gain = stats.paired_gain(
        [[task_results(b["id"]).get(t, False) for t in task_ids]
         for b in baselines],
        [candidate[t] for t in task_ids])
    decision = stats.promotion(
        [b["pass_rate"] or 0 for b in baselines], val_run["pass_rate"] or 0,
        len(task_ids),
        [b.get("duration_s") or 0 for b in baselines],
        val_run.get("duration_s") or 0,
        [b.get("tokens_used") or 0 for b in baselines],
        val_run.get("tokens_used") or 0,
        gain=gain)
    db.update("revisions", {"id": "eq." + str(revision["id"])}, {
        "status": "kept" if decision["kept"] else "dropped",
        "drop_reason": decision["drop_reason"],
        "gain": decision["gain"],
        "noise_at_decision": decision["noise"],
        "intervals": {"val": {"low": val_run.get("wilson_low"),
                              "high": val_run.get("wilson_high")},
                      "baseline_rates": [b["pass_rate"] for b in baselines]},
    })
    return decision


# --- iterations ----------------------------------------------------------

def _allow_listed_failures(db, run):
    """Reflector input. Allow-list only: task text, transcript, failing
    test names, error output. Test bodies are never read here."""
    attempts = [a for a in db.select("attempts", {"run_id": "eq." + str(run["id"])})
                if a["status"] in ("fail", "error")]
    tasks = {t["id"]: t for t in db.select(
        "tasks", {"task_set_id": "eq." + str(run["task_set_id"]),
                  "split": "eq." + run["split"]})}
    failures = []
    for attempt in attempts[:25]:
        task = tasks.get(attempt["task_id"], {})
        transcript = attempt.get("failure_excerpt") or ""
        if attempt.get("transcript_ref"):
            bucket, _, path = attempt["transcript_ref"].partition("/")
            try:
                transcript = db.storage_download(bucket, path)[:8000]
            except DBError:
                pass
        failures.append({
            "task_title": task.get("title"),
            "task_text": task.get("prompt"),
            "transcript": transcript,
            "failing_tests": attempt.get("failing_tests") or [],
            "error_output": attempt.get("failure_excerpt"),
        })
    return failures


def process_iteration(db, cfg, iteration):
    used = {"iteration": int(iteration.get("tokens_used") or 0),
            "day": _day_used(db)}
    caps = {"iteration": cfg.iteration_token_cap, "day": cfg.day_token_cap}

    def call(role, messages):
        estimate = cfg.per_call_max_tokens
        scope = check_caps(used, caps, estimate)
        if scope:
            raise CapExceeded(scope)
        resp = llm.complete(cfg, role, messages, max_tokens=estimate)
        used["iteration"] += resp.tokens_total
        used["day"] += resp.tokens_total
        return resp

    runs = db.select("runs", {"id": "eq." + str(iteration["based_on_run_id"]),
                              "limit": "1"})
    if not runs:
        raise DBError("iteration based_on_run_id not found")
    run = runs[0]
    playbooks = db.select("playbooks", {"id": "eq." + str(run["playbook_id"]),
                                       "limit": "1"})
    parent = playbooks[0] if playbooks else {"full_text": "", "version": 0}
    failures = _allow_listed_failures(db, run)
    if not failures:
        _finish_job(db, "iterations", iteration,
                    {"status": "done", "tokens_used": used["iteration"]})
        return {"status": "done", "iteration_id": iteration["id"],
                "note": "no failures to learn from"}

    lessons = parse_lessons(call("reflector",
                                 prompts.reflector_messages(failures)).text)
    for lesson in lessons:
        db.insert("reflections", {"run_id": run["id"], **lesson})
    delta = call("curator", prompts.curator_messages(
        parent.get("full_text", ""), lessons)).text.strip()
    new_text = apply_delta(parent.get("full_text", ""), delta)

    canaries = [t.get("canary") for t in db.select(
        "tasks", {"task_set_id": "eq." + str(run["task_set_id"]),
                  "select": "canary"})]
    check = leak.leak_check({
        "playbook": new_text, "delta": delta,
        "prompts": prompts.SOLVER_SYSTEM + prompts.REFLECTOR_SYSTEM
                   + prompts.CURATOR_SYSTEM,
        "transcripts": json.dumps(failures),
    }, canaries)

    playbook = db.insert("playbooks", {
        "version": int(parent.get("version") or 0) + 1,
        "full_text": new_text,
        "content_hash": hashlib.sha256(new_text.encode()).hexdigest(),
        "parent_id": parent.get("id"),
    })
    revision = {
        "playbook_id": playbook["id"], "delta_text": delta,
        "based_on_run_id": run["id"],
        "status": "pending" if check["passed"] else "dropped",
        "drop_reason": None if check["passed"] else "canary leak in "
                       + ", ".join(check["hits"]),
        "leak_check_passed": check["passed"],
        "canary_hit": not check["passed"],
        "run_config": {
            "model": cfg.solver.model, "model_version": cfg.solver.model,
            "temperature": cfg.temperature, "seed": cfg.seed,
            "prompt_hashes": prompts.prompt_hashes(),
            "tool_versions": prompts.TOOL_VERSIONS,
            "fallback_model": None,
        },
    }
    try:
        revision_row = db.insert("revisions", revision)
    except DBError:
        # Schema may only allow kept/dropped; pending becomes dropped
        # with a marker maybe_evaluate_revision still recognizes.
        revision["status"] = "dropped"
        if check["passed"]:
            revision["drop_reason"] = "awaiting replay"
        revision_row = _insert_maybe(db, "revisions", revision,
                                     optional=("canary_hit",))

    enqueued = []
    if check["passed"]:
        for split in ("train", "val"):
            row = _insert_maybe(db, "runs", {
                "playbook_id": playbook["id"],
                "task_set_id": run["task_set_id"], "split": split,
                "status": "queued", "is_public": False,
                "model": cfg.solver.model, "model_version": cfg.solver.model,
                "temperature": cfg.temperature, "seed": cfg.seed,
                "revision_id": revision_row["id"],
            }, optional=("revision_id",))
            enqueued.append(row["id"])
    _update_maybe(db, "iterations",
                  {"id": "eq." + str(iteration["id"]),
                   **({"lease_id": "eq." + str(iteration["lease_id"])}
                      if iteration.get("lease_id") else {})},
                  {"status": "done", "tokens_used": used["iteration"],
                   "step": "done"}, optional=("step",))
    _record_day_used(db, cfg, used["day"])
    return {"status": "done", "iteration_id": iteration["id"],
            "playbook_id": playbook["id"], "revision_id": revision_row["id"],
            "leak_check_passed": check["passed"], "enqueued_runs": enqueued,
            "tokens_used": used["iteration"]}


# --- tick ----------------------------------------------------------------

def tick(db, cfg):
    """Claim and process one iteration, else one run, else idle."""
    try:
        iteration = _claim(db, cfg, "iterations", "claim_iteration")
    except DBError:
        iteration = None  # iterations table may not exist in schema yet
    if iteration:
        try:
            return {"kind": "iteration", **process_iteration(db, cfg, iteration)}
        except CapExceeded as e:
            _finish_job(db, "iterations", iteration,
                        {"status": "capped",
                         "halt_reason": cap_reason(
                             e.scope, {"iteration": cfg.iteration_token_cap,
                                       "day": cfg.day_token_cap}[e.scope])})
            return {"kind": "iteration", "status": "capped",
                    "iteration_id": iteration["id"], "halt_reason": e.scope}
        except Exception as e:  # job must not stay running forever
            _finish_job(db, "iterations", iteration,
                        {"status": "failed", "halt_reason": str(e)[:300]})
            return {"kind": "iteration", "status": "failed",
                    "iteration_id": iteration["id"], "error": str(e)[:300]}
    run = _claim(db, cfg, "runs", "claim_run")
    if not run:
        return {"kind": "idle", "status": "idle"}
    try:
        return {"kind": "run", **process_run(db, cfg, run)}
    except Exception as e:
        _finish_job(db, "runs", run, {"status": "failed",
                                      "halt_reason": str(e)[:300],
                                      "finished_at": _iso(_now())})
        return {"kind": "run", "status": "failed", "run_id": run["id"],
                "error": str(e)[:300]}
