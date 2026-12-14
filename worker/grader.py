"""Turn a sandbox result plus attempt accounting into an attempt grade.

Terminal labels are contract (DESIGN-COPY 16): status error with the
label in grade_reason.
"""

LABEL_TIMEOUT = "timeout (5-minute cap)"
LABEL_STEP_LIMIT = "step limit (10 steps)"
LABEL_TOKEN_LIMIT = "token limit (8,000 tokens)"


def grade(sandbox_result, steps=0, tokens_used=0, elapsed_s=0.0,
          step_cap=10, token_cap=8000, time_cap_s=300):
    """Returns attempt fields: status, failing_tests, failure_excerpt,
    grade_reason. Cap labels win over a sandbox verdict: an attempt
    that blew a cap did not finish, whatever the last test run said.
    """
    result = sandbox_result or {}
    base = {
        "failing_tests": list(result.get("failing_tests") or []),
        "failure_excerpt": (result.get("excerpt") or "")[:2000] or None,
    }
    if result.get("timed_out") or elapsed_s >= time_cap_s:
        return {**base, "status": "error", "grade_reason": LABEL_TIMEOUT}
    if tokens_used >= token_cap:
        return {**base, "status": "error", "grade_reason": LABEL_TOKEN_LIMIT}
    if steps >= step_cap and not result.get("passed"):
        return {**base, "status": "error", "grade_reason": LABEL_STEP_LIMIT}
    if result.get("passed"):
        return {**base, "status": "pass", "failing_tests": [],
                "failure_excerpt": None, "grade_reason": "all tests passed"}
    failing = base["failing_tests"]
    reason = "failing tests: " + ", ".join(failing) if failing else "tests failed"
    return {**base, "status": "fail", "grade_reason": reason}
