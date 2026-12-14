"""execute(code, tests) behind one interface.

Local fallback: subprocess in a temp dir, stripped env, resource
limits, hard timeout. It is not a real sandbox (no network namespace),
so it is for stub/demo runs on a trusted host only. E2B is the real
sandbox; its adapter is a typed stub until a key exists to verify the
HTTPS flow against, because an untested adapter that silently runs
code somewhere unexpected is worse than a loud error.

Test bodies enter here and only here. The result carries pass/fail,
failing test names, and an excerpt with test source lines stripped.
"""

import json
import os
import subprocess
import sys
import tempfile
import time

try:
    import resource
except ImportError:  # non-POSIX
    resource = None


class SandboxError(Exception):
    pass


class E2BNotReady(SandboxError):
    pass


_HARNESS = '''
import json, sys, traceback
sys.path.insert(0, ".")
result = {"passed": False, "failing_tests": [], "excerpt": ""}
try:
    import solution
except BaseException:
    result["failing_tests"] = ["import"]
    result["excerpt"] = traceback.format_exc()
    print(json.dumps(result)); sys.exit(0)

ns = {k: v for k, v in vars(solution).items() if not k.startswith("__")}
try:
    exec(compile(open("tests.py").read(), "tests.py", "exec"), ns)
except BaseException:
    result["failing_tests"] = ["tests"]
    result["excerpt"] = traceback.format_exc()
    print(json.dumps(result)); sys.exit(0)

entry = sys.argv[1] if len(sys.argv) > 1 else ""
check = ns.get("check")
test_fns = sorted(k for k, v in ns.items()
                  if k.startswith("test_") and callable(v))
failures = []
if callable(check):
    candidate = getattr(solution, entry, None) if entry else None
    if candidate is None:
        fns = [v for v in vars(solution).values()
               if callable(v) and getattr(v, "__module__", "") == "solution"]
        candidate = fns[-1] if fns else None
    try:
        check(candidate)
    except BaseException:
        failures.append("check")
        result["excerpt"] = traceback.format_exc()
elif test_fns:
    for name in test_fns:
        try:
            ns[name]()
        except BaseException:
            failures.append(name)
            if not result["excerpt"]:
                result["excerpt"] = traceback.format_exc()
result["failing_tests"] = failures
result["passed"] = not failures
print(json.dumps(result))
'''


def _scrub(excerpt, tmpdir):
    """Drop test source lines and local paths from a traceback.

    The reflector may see error output, never a test body. Traceback
    source lines from tests.py are test body, so they go.
    """
    lines = []
    skip_next_source = False
    for line in (excerpt or "").splitlines():
        if 'File "tests.py"' in line or "File 'tests.py'" in line:
            skip_next_source = True
            continue
        if skip_next_source and line.startswith("    ") and "File " not in line:
            skip_next_source = False
            continue
        skip_next_source = False
        lines.append(line.replace(tmpdir, "<sandbox>"))
    return "\n".join(lines)[-2000:]


def _limits():
    if resource is None:
        return
    # CPU seconds, address space, file size. Best effort per platform.
    for what, value in ((resource.RLIMIT_CPU, 60),
                        (resource.RLIMIT_AS, 512 * 1024 * 1024),
                        (resource.RLIMIT_FSIZE, 10 * 1024 * 1024)):
        try:
            resource.setrlimit(what, (value, value))
        except (ValueError, OSError):
            pass


def execute_local(code, tests, timeout_s=30, entry_point=""):
    started = time.monotonic()
    with tempfile.TemporaryDirectory(prefix="loop-lab-") as tmpdir:
        for name, content in (("solution.py", code), ("tests.py", tests),
                              ("harness.py", _HARNESS)):
            with open(os.path.join(tmpdir, name), "w") as f:
                f.write(content)
        env = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"),
               "PYTHONDONTWRITEBYTECODE": "1", "HOME": tmpdir}
        try:
            proc = subprocess.run(
                [sys.executable, "-I", "harness.py", entry_point or ""],
                cwd=tmpdir, env=env, capture_output=True, text=True,
                timeout=timeout_s, preexec_fn=_limits if os.name == "posix" else None,
            )
        except subprocess.TimeoutExpired:
            return {"passed": False, "failing_tests": ["timeout"],
                    "excerpt": "sandbox timeout after %ss" % timeout_s,
                    "duration_s": time.monotonic() - started,
                    "timed_out": True}
        duration = time.monotonic() - started
        for line in reversed(proc.stdout.splitlines()):
            try:
                result = json.loads(line)
                break
            except ValueError:
                continue
        else:
            return {"passed": False, "failing_tests": ["harness"],
                    "excerpt": _scrub(proc.stderr or proc.stdout, tmpdir),
                    "duration_s": duration, "timed_out": False}
        result["excerpt"] = _scrub(result.get("excerpt", ""), tmpdir)
        result["duration_s"] = duration
        result["timed_out"] = False
        return result


def execute_e2b(cfg, code, tests, timeout_s=30, entry_point=""):
    raise E2BNotReady(
        "E2B adapter not implemented yet: no key has been available to "
        "verify the HTTPS sandbox flow. Set SANDBOX=local for stub/demo "
        "runs, or implement execute_e2b against a real E2B account.")


def execute(cfg, code, tests, timeout_s=30, entry_point=""):
    if cfg.sandbox_backend() == "e2b":
        return execute_e2b(cfg, code, tests, timeout_s, entry_point)
    return execute_local(code, tests, timeout_s, entry_point)
