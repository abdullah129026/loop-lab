"""One complete() interface over an OpenAI-compatible chat API.

Groq today (openai/gpt-oss-120b for every role), anything compatible
tomorrow: base_url and model are config, per role. Stdlib urllib only.
With no key, or LLM_STUB=1, a deterministic stub answers so the whole
loop builds, tests, and demos offline. Keys never appear in errors.
"""

import json
import re
import urllib.error
import urllib.request
from dataclasses import dataclass


class LLMError(Exception):
    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


@dataclass
class LLMResponse:
    text: str
    tokens_in: int = 0
    tokens_out: int = 0
    model: str = ""

    @property
    def tokens_total(self):
        return self.tokens_in + self.tokens_out


def complete(cfg, role, messages, max_tokens=2000, temperature=None):
    """role: solver | reflector | curator. messages: [{role, content}]."""
    if cfg.use_stub(role):
        return StubLLM().complete(role, messages, max_tokens)
    rc = cfg.role(role)
    body = {
        "model": rc.model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": cfg.temperature if temperature is None else temperature,
    }
    req = urllib.request.Request(
        rc.base_url.rstrip("/") + "/chat/completions",
        data=json.dumps(body).encode(),
        headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer " + rc.api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            payload = json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        # Body can echo request details; keep only the status and a slice.
        detail = e.read().decode(errors="replace")[:300]
        raise LLMError("llm http %s: %s" % (e.code, detail), status=e.code)
    except (urllib.error.URLError, TimeoutError) as e:
        raise LLMError("llm unreachable: %s" % e)
    try:
        text = payload["choices"][0]["message"]["content"] or ""
    except (KeyError, IndexError, TypeError):
        raise LLMError("llm response had no message content")
    usage = payload.get("usage") or {}
    return LLMResponse(
        text=text,
        tokens_in=int(usage.get("prompt_tokens") or 0),
        tokens_out=int(usage.get("completion_tokens") or 0),
        model=payload.get("model") or rc.model,
    )


# Canned solutions for common demo task shapes. Anything else gets a
# signature-preserving stub body, which fails honestly in grading.
_STUB_SOLUTIONS = {
    "add": "def add(a, b):\n    return a + b\n",
    "subtract": "def subtract(a, b):\n    return a - b\n",
    "multiply": "def multiply(a, b):\n    return a * b\n",
    "is_even": "def is_even(n):\n    return n % 2 == 0\n",
    "is_odd": "def is_odd(n):\n    return n % 2 == 1\n",
    "reverse_string": "def reverse_string(s):\n    return s[::-1]\n",
    "factorial": (
        "def factorial(n):\n"
        "    result = 1\n"
        "    for i in range(2, n + 1):\n"
        "        result *= i\n"
        "    return result\n"
    ),
    "fibonacci": (
        "def fibonacci(n):\n"
        "    a, b = 0, 1\n"
        "    for _ in range(n):\n"
        "        a, b = b, a + b\n"
        "    return a\n"
    ),
    "max_of_list": "def max_of_list(xs):\n    return max(xs) if xs else None\n",
    "sum_list": "def sum_list(xs):\n    return sum(xs)\n",
}


class StubLLM:
    """Deterministic offline adapter. Same input, same output, fake usage."""

    def complete(self, role, messages, max_tokens=2000):
        prompt = "\n".join(m.get("content", "") for m in messages)
        if role == "solver":
            text = "```python\n" + self._solve(prompt) + "```"
        elif role == "reflector":
            text = json.dumps([{
                "failure_cluster": "edge cases",
                "lesson_text": "Check empty input, zero, and negative "
                               "values before writing the function body.",
            }])
        else:  # curator: delta lines, + adds a bullet, - removes one
            text = ("+ Check empty input, zero, and negative values "
                    "before writing the function body.")
        # Rough token estimate so caps and meters move in stub runs.
        return LLMResponse(
            text=text,
            tokens_in=max(1, len(prompt) // 4),
            tokens_out=max(1, len(text) // 4),
            model="stub",
        )

    def _solve(self, prompt):
        match = re.search(r"def\s+(\w+)\s*\(([^)]*)\)\s*:", prompt)
        if not match:
            return "def solution():\n    return None\n"
        name, args = match.group(1), match.group(2)
        if name in _STUB_SOLUTIONS:
            return _STUB_SOLUTIONS[name]
        return "def %s(%s):\n    return None\n" % (name, args)
