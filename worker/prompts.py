"""Solver, reflector, and curator prompts, plus hashes for run_config.

Reflector and curator inputs are allow-listed in loop.py: task text,
transcript, failing test names, error output. Never a test body.
"""

import hashlib
import json

TOOL_VERSIONS = {"read": "1", "write": "1", "run_tests": "1"}

SOLVER_SYSTEM = """You solve one Python function task.
Tools available to you, simulated by the harness:
- read: the task text below is the file you read.
- write: reply with exactly one fenced python code block. That is the file.
- run_tests: after every write, the harness runs the tests and replies
  with failing test names and error output. You never see test code.
Follow the playbook. Keep the exact function signature from the task.
No imports beyond the standard library. No prints."""

REFLECTOR_SYSTEM = """You study failed attempts at Python function tasks.
You receive task text, the agent transcript, failing test names, and
error output. You never receive test code or expected outputs, and you
must not guess them.
Cluster the failures by root cause. Reply with a JSON array only:
[{"failure_cluster": "short name", "lesson_text": "one general lesson"}]
Lessons must generalize to unseen tasks. No task-specific answers."""

CURATOR_SYSTEM = """You maintain a playbook: a markdown list of short rules
an agent follows when solving Python function tasks.
You receive the current playbook and lessons from failed attempts.
Reply with delta lines only, one per line:
+ rule text    adds a bullet
- rule text    removes the bullet with exactly that text
Keep the playbook short. Merge overlapping rules instead of appending.
Rules must generalize. Never mention a specific task, test, or answer."""


def solver_messages(playbook_text, task_prompt, feedback=None):
    messages = [
        {"role": "system", "content": SOLVER_SYSTEM},
        {"role": "user", "content": "Playbook:\n%s\n\nTask:\n%s"
                                     % (playbook_text or "(empty)", task_prompt)},
    ]
    if feedback:
        messages.append({"role": "user", "content": feedback})
    return messages


def reflector_messages(failures):
    """failures: allow-listed dicts only, built in loop.py."""
    return [
        {"role": "system", "content": REFLECTOR_SYSTEM},
        {"role": "user", "content": json.dumps(failures, indent=2)},
    ]


def curator_messages(playbook_text, lessons):
    return [
        {"role": "system", "content": CURATOR_SYSTEM},
        {"role": "user", "content": "Current playbook:\n%s\n\nLessons:\n%s"
                                     % (playbook_text or "(empty)",
                                        json.dumps(lessons, indent=2))},
    ]


def _hash(text):
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def prompt_hashes():
    return {
        "solver": _hash(SOLVER_SYSTEM),
        "reflector": _hash(REFLECTOR_SYSTEM),
        "curator": _hash(CURATOR_SYSTEM),
    }
