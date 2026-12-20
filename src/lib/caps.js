// Token and quota caps. Dec 14 decision: $0 budget, Groq free tier only
// (200K tokens/day shared cap), so dollar caps became token caps. The
// usd_cap columns stay in the schema at 0; nothing here reads them.
//
// Pure helpers first (unit tested), then the two count queries the routes
// share. The client is passed in, so this module imports under plain node.

export const CAP_DEFAULTS = {
  per_run_tokens: 60000,
  per_iteration_tokens: 120000,
  per_day_tokens: 200000,
  iterations_per_day: 3,
  daily_run_quota: 12,
};

// Ranges keep a typo in Settings from either starving the loop (cap near
// zero) or removing the ceiling the free tier depends on.
export const CAP_RANGES = {
  per_run_tokens: [1000, 200000],
  per_iteration_tokens: [1000, 400000],
  per_day_tokens: [1000, 1000000],
  iterations_per_day: [1, 10],
};

// budgets.scope values for the three token caps.
export const CAP_SCOPES = {
  per_run_tokens: 'run',
  per_iteration_tokens: 'iteration',
  per_day_tokens: 'day',
};

// Validate a caps save body. Any subset of the editable fields is fine;
// at least one must be present. Returns {ok, values} or {ok, error}.
export function validateCaps(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Send a JSON body with the caps to save.' };
  }
  const values = {};
  for (const [field, [min, max]] of Object.entries(CAP_RANGES)) {
    if (body[field] === undefined) continue;
    const value = body[field];
    if (!Number.isInteger(value) || value < min || value > max) {
      return { ok: false, error: `${field} must be a whole number between ${min} and ${max}.` };
    }
    values[field] = value;
  }
  if (Object.keys(values).length === 0) {
    return { ok: false, error: 'Nothing to save. Send at least one cap.' };
  }
  return { ok: true, values };
}

// Caps in force: budget rows win, defaults fill the gaps. The latest row
// per scope is the current one; older rows are past windows.
export function mergeCaps(budgetRows, profile) {
  const caps = { ...CAP_DEFAULTS };
  const latest = latestBudgetByScope(budgetRows);
  for (const [field, scope] of Object.entries(CAP_SCOPES)) {
    const row = latest[scope];
    if (row && Number.isFinite(row.token_cap)) caps[field] = row.token_cap;
  }
  if (profile && Number.isInteger(profile.iterations_per_day)) {
    caps.iterations_per_day = profile.iterations_per_day;
  }
  if (profile && Number.isInteger(profile.daily_run_quota) && profile.daily_run_quota > 0) {
    caps.daily_run_quota = profile.daily_run_quota;
  }
  return caps;
}

export function latestBudgetByScope(budgetRows) {
  const latest = {};
  for (const row of budgetRows || []) {
    if (!row || !row.scope) continue;
    const prev = latest[row.scope];
    if (!prev || String(row.window_start || '') >= String(prev.window_start || '')) {
      latest[row.scope] = row;
    }
  }
  return latest;
}

// Quota day is the UTC day. Groq's free cap resets on its own clock, and
// one fixed boundary keeps the count honest from any timezone.
export function startOfDayUtc(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
}

export function isTodayUtc(iso, now = new Date()) {
  if (!iso) return false;
  return String(iso).slice(0, 10) === startOfDayUtc(now).slice(0, 10);
}

// One quota check shape for runs, iterations, and tokens.
export function checkQuota(used, limit) {
  const u = Number.isFinite(used) ? used : 0;
  const l = Number.isFinite(limit) ? limit : 0;
  return { allowed: u < l, used: u, limit: l, remaining: Math.max(0, l - u) };
}

// Tokens spent today, from the day budget row. A row from a past window
// means the worker has not opened today's window yet: usage is zero.
export function tokensUsedToday(budgetRows, now = new Date()) {
  const day = latestBudgetByScope(budgetRows).day;
  if (!day || !isTodayUtc(day.window_start, now)) return 0;
  return Number.isFinite(day.used_tokens) ? day.used_tokens : 0;
}

// Pinned run config, stamped on every enqueued run so a result traces to
// exactly what ran. One model for solver and reflector (Groq free tier).
// Defaults must match the worker defaults in worker/config.py, or the
// stamp lies about what actually ran when the env vars are unset.
export function runConfigFromEnv(env = process.env) {
  const temperature = env.LLM_TEMPERATURE ? Number(env.LLM_TEMPERATURE) : NaN;
  const seed = env.RUN_SEED ? Number(env.RUN_SEED) : NaN;
  return {
    model: env.LLM_MODEL || 'openai/gpt-oss-120b',
    temperature: Number.isFinite(temperature) ? temperature : 0.2,
    seed: Number.isInteger(seed) ? seed : 42,
  };
}

// Shared reads. Each throws on a database error; routes catch and 500.

export async function getProfile(sb, ownerId) {
  const { data, error } = await sb
    .from('profiles')
    .select('id, email, daily_run_quota, iterations_per_day, created_at')
    .eq('id', ownerId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function getBudgetRows(sb) {
  const { data, error } = await sb
    .from('budgets')
    .select('id, scope, token_cap, usd_cap, used_tokens, used_usd, window_start')
    .order('window_start', { ascending: false })
    .limit(30);
  if (error) throw error;
  return data || [];
}

export async function countRunsToday(sb, ownerId, now = new Date()) {
  const { count, error } = await sb
    .from('runs')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', ownerId)
    .gte('created_at', startOfDayUtc(now));
  if (error) throw error;
  return count || 0;
}

export async function countIterationsToday(sb, ownerId, now = new Date()) {
  const { count, error } = await sb
    .from('iterations')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', ownerId)
    .gte('created_at', startOfDayUtc(now));
  if (error) throw error;
  return count || 0;
}
