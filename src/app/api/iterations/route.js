import { json, badRequest, unauthorized, notFound, unconfigured, tooMany, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUserId } from '@/lib/auth';
import { isUuid, readJson } from '@/lib/validate';
import {
  mergeCaps, checkQuota, tokensUsedToday,
  getProfile, getBudgetRows, countIterationsToday,
} from '@/lib/caps';
import { log, logError } from '@/lib/log';

const ITERATION_FIELDS =
  'id, owner_id, status, step, based_on_run_id, revision_id, error, created_at, updated_at';

// GET /api/iterations: the owner's iteration jobs, newest first.
export async function GET(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const ownerId = await sessionUserId(request);
  if (!ownerId) return unauthorized();
  try {
    const { data, error } = await sb
      .from('iterations')
      .select(ITERATION_FIELDS)
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;
    return json({ iterations: data || [] });
  } catch (e) {
    logError('iterations.list_failed', e, {});
    return internal();
  }
}

// POST /api/iterations: start one loop iteration (reflect, curate, replay
// as one job). Body may carry based_on_run_id, the run the Reflector reads.
// Enforces iterations per day and the day token cap before enqueueing.
export async function POST(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const ownerId = await sessionUserId(request);
  if (!ownerId) return unauthorized();
  const body = (await readJson(request)) || {};
  if (body.based_on_run_id !== undefined && body.based_on_run_id !== null && !isUuid(body.based_on_run_id)) {
    return badRequest('based_on_run_id must be a run id, or left out.');
  }
  try {
    if (body.based_on_run_id) {
      const { data: run, error } = await sb
        .from('runs')
        .select('id, owner_id')
        .eq('id', body.based_on_run_id)
        .maybeSingle();
      if (error) throw error;
      if (!run || run.owner_id !== ownerId) return notFound('No run at that id. Check the URL.');
    }
    const [profile, budgetRows, iterationsToday] = await Promise.all([
      getProfile(sb, ownerId),
      getBudgetRows(sb),
      countIterationsToday(sb, ownerId),
    ]);
    const caps = mergeCaps(budgetRows, profile);
    const quota = checkQuota(iterationsToday, caps.iterations_per_day);
    if (!quota.allowed) {
      return tooMany(`Iteration cap reached (${quota.used} of ${quota.limit} iterations today). Iterations reset at UTC midnight.`);
    }
    const tokenQuota = checkQuota(tokensUsedToday(budgetRows), caps.per_day_tokens);
    if (!tokenQuota.allowed) {
      return tooMany(`Day token cap reached (${tokenQuota.used} of ${tokenQuota.limit} tokens today). Raise it in Settings or wait for UTC midnight.`);
    }
    const { data, error } = await sb
      .from('iterations')
      .insert({
        owner_id: ownerId,
        status: 'queued',
        step: 'reflect',
        based_on_run_id: body.based_on_run_id || null,
      })
      .select(ITERATION_FIELDS)
      .single();
    if (error) throw error;
    log('iteration.enqueued', { iteration_id: data.id });
    return json({ iteration: data }, 201);
  } catch (e) {
    logError('iterations.enqueue_failed', e, {});
    return internal();
  }
}
