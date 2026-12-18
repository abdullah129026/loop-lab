import { json, badRequest, unauthorized, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUser } from '@/lib/auth';
import { readJson } from '@/lib/validate';
import {
  CAP_SCOPES, validateCaps, mergeCaps, latestBudgetByScope,
  tokensUsedToday, startOfDayUtc,
  getProfile, getBudgetRows, countRunsToday, countIterationsToday,
} from '@/lib/caps';
import { log, logError } from '@/lib/log';

// Caps payload shared by GET and POST, so Settings renders the same shape
// after a save as on load.
async function capsPayload(sb, ownerId) {
  const [profile, budgetRows, runsToday, iterationsToday] = await Promise.all([
    getProfile(sb, ownerId),
    getBudgetRows(sb),
    countRunsToday(sb, ownerId),
    countIterationsToday(sb, ownerId),
  ]);
  const caps = mergeCaps(budgetRows, profile);
  const latest = latestBudgetByScope(budgetRows);
  const budgets = ['run', 'iteration', 'day'].map((scope) => {
    const row = latest[scope];
    return {
      scope,
      token_cap: row ? row.token_cap : caps[{ run: 'per_run_tokens', iteration: 'per_iteration_tokens', day: 'per_day_tokens' }[scope]],
      usd_cap: 0,
      used_tokens: row ? row.used_tokens || 0 : 0,
      used_usd: 0,
      window_start: row ? row.window_start : null,
    };
  });
  return {
    email: profile ? profile.email : null,
    caps,
    budgets,
    usage: {
      tokens_today: tokensUsedToday(budgetRows),
      runs_today: runsToday,
      iterations_today: iterationsToday,
    },
    quota: {
      daily_run_quota: caps.daily_run_quota,
      runs_today: runsToday,
      runs_remaining: Math.max(0, caps.daily_run_quota - runsToday),
      iterations_per_day: caps.iterations_per_day,
      iterations_today: iterationsToday,
      iterations_remaining: Math.max(0, caps.iterations_per_day - iterationsToday),
    },
  };
}

// GET /api/caps: caps in force, budget rows, and today's usage. Owner only.
export async function GET(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const user = await sessionUser(request);
  if (!user) return unauthorized();
  try {
    return json(await capsPayload(sb, user.id));
  } catch (e) {
    logError('caps.get_failed', e, {});
    return internal();
  }
}

// POST /api/caps: save caps. Token caps are editable now that dollars are
// gone: per_run_tokens, per_iteration_tokens, per_day_tokens, plus
// iterations_per_day. Any subset, ranges checked in validateCaps. Caps
// apply to the next run, never to a running one, so a cap below today's
// usage still saves and returns a warning.
export async function POST(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const user = await sessionUser(request);
  if (!user) return unauthorized();
  const body = await readJson(request);
  if (!body) return badRequest('Send a JSON body with the caps to save.');
  const parsed = validateCaps(body);
  if (!parsed.ok) return badRequest(parsed.error);
  try {
    const budgetRows = await getBudgetRows(sb);
    const latest = latestBudgetByScope(budgetRows);
    for (const [field, scope] of Object.entries(CAP_SCOPES)) {
      if (parsed.values[field] === undefined) continue;
      const row = latest[scope];
      if (row) {
        const { error } = await sb
          .from('budgets')
          .update({ token_cap: parsed.values[field], usd_cap: 0 })
          .eq('id', row.id);
        if (error) throw error;
      } else {
        const { error } = await sb.from('budgets').insert({
          scope,
          token_cap: parsed.values[field],
          usd_cap: 0,
          used_tokens: 0,
          used_usd: 0,
          window_start: startOfDayUtc(),
        });
        if (error) throw error;
      }
    }
    if (parsed.values.iterations_per_day !== undefined) {
      const profile = await getProfile(sb, user.id);
      const { error } = await sb.from('profiles').upsert(
        {
          id: user.id,
          email: user.email,
          daily_run_quota: profile ? profile.daily_run_quota : 12,
          iterations_per_day: parsed.values.iterations_per_day,
        },
        { onConflict: 'id' },
      );
      if (error) throw error;
    }
    const payload = await capsPayload(sb, user.id);
    const warnings = [];
    if (payload.caps.per_day_tokens < payload.usage.tokens_today) {
      warnings.push(
        `This cap is below what you have already used today (${payload.usage.tokens_today} tokens). It applies from tomorrow.`,
      );
    }
    log('caps.saved', { fields: Object.keys(parsed.values) });
    return json({ ...payload, saved: true, warnings });
  } catch (e) {
    logError('caps.save_failed', e, {});
    return internal();
  }
}
