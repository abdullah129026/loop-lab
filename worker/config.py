"""Env config for the loop worker. No secrets are ever logged from here."""

import os
import socket
from dataclasses import dataclass, field


def _int(env, name, default):
    raw = env.get(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except ValueError:
        return default


def _float(env, name, default):
    raw = env.get(name)
    if raw is None or raw == "":
        return default
    try:
        return float(raw)
    except ValueError:
        return default


@dataclass
class RoleConfig:
    base_url: str
    model: str
    api_key: str = ""


@dataclass
class Config:
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    worker_secret: str = ""
    e2b_api_key: str = ""
    sandbox_mode: str = "auto"  # auto | local | e2b
    llm_stub: bool = False
    temperature: float = 0.2
    seed: int = 42
    # Caps, in tokens. Cost is tokens: the provider is free tier, dollars are 0.
    attempt_token_cap: int = 8000
    attempt_step_cap: int = 10
    attempt_time_cap_s: int = 300
    run_token_cap: int = 60000
    iteration_token_cap: int = 120000
    day_token_cap: int = 200000
    per_call_max_tokens: int = 2000
    lease_seconds: int = 600
    worker_id: str = field(default_factory=lambda: socket.gethostname())
    solver: RoleConfig = None
    reflector: RoleConfig = None

    @property
    def db_configured(self):
        return bool(self.supabase_url and self.supabase_service_role_key)

    def role(self, name):
        # Curator shares the reflector config unless split later.
        if name == "solver":
            return self.solver
        return self.reflector

    def use_stub(self, role_name):
        return self.llm_stub or not self.role(role_name).api_key

    def sandbox_backend(self):
        if self.sandbox_mode in ("local", "e2b"):
            return self.sandbox_mode
        return "e2b" if self.e2b_api_key else "local"


def from_env(env=None):
    env = os.environ if env is None else env
    base_url = env.get("LLM_BASE_URL") or "https://api.groq.com/openai/v1"
    model = env.get("LLM_MODEL") or "openai/gpt-oss-120b"
    shared_key = env.get("GROQ_API_KEY") or env.get("LLM_API_KEY") or ""

    def role(prefix):
        return RoleConfig(
            base_url=env.get(prefix + "_BASE_URL") or base_url,
            model=env.get(prefix + "_MODEL") or model,
            api_key=env.get(prefix + "_API_KEY") or shared_key,
        )

    return Config(
        supabase_url=(env.get("SUPABASE_URL") or "").rstrip("/"),
        supabase_service_role_key=env.get("SUPABASE_SERVICE_ROLE_KEY") or "",
        worker_secret=env.get("WORKER_SECRET") or "",
        e2b_api_key=env.get("E2B_API_KEY") or "",
        sandbox_mode=(env.get("SANDBOX") or "auto").lower(),
        llm_stub=(env.get("LLM_STUB") or "") in ("1", "true", "yes"),
        temperature=_float(env, "LLM_TEMPERATURE", 0.2),
        seed=_int(env, "LLM_SEED", 42),
        attempt_token_cap=_int(env, "ATTEMPT_TOKEN_CAP", 8000),
        attempt_step_cap=_int(env, "ATTEMPT_STEP_CAP", 10),
        attempt_time_cap_s=_int(env, "ATTEMPT_TIME_CAP_S", 300),
        run_token_cap=_int(env, "RUN_TOKEN_CAP", 60000),
        iteration_token_cap=_int(env, "ITERATION_TOKEN_CAP", 120000),
        day_token_cap=_int(env, "DAY_TOKEN_CAP", 200000),
        per_call_max_tokens=_int(env, "PER_CALL_MAX_TOKENS", 2000),
        lease_seconds=_int(env, "LEASE_SECONDS", 600),
        worker_id=env.get("WORKER_ID") or socket.gethostname(),
        solver=role("SOLVER"),
        reflector=role("REFLECTOR"),
    )
