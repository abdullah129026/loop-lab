import { json, badRequest, unauthorized, notFound, unconfigured, conflict, tooMany, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUserId } from '@/lib/auth';
import { isUuid } from '@/lib/validate';
import {
  mergeCaps, checkQuota, tokensUsedToday, runConfigFromEnv,
  getProfile, getBudgetRows, countRunsToday,
} from '@/lib/caps';
import { RUN_FIELDS, serializeRun, fetchPlaybookVersions } from '@/lib/serialize';
import { log, logError } from '@/lib/log';

// POST /api/runs/[id]/retry: enqueue a fresh run with the same playbook,
// task set, and split. Only failed or capped runs retry; the old row stays
// as the record. Counts against the daily run quota like any enqueue.
export async function POST(request, ctx) {
  const sb = service();
  if (!sb) return unconfigured();
  const ownerId = await sessionUserId(request);
  if (!ownerId) return unauthorized();
  const { id } = await ctx.params;
  if (!isUuid(id)) return badRequest('That run id is not valid. Check the URL.');
  try {
    const { data: run, error } = await sb
      .from('runs')
      .select(RUN_FIELDS)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!run || run.owner_id !== ownerId) return notFound('No run at that id. Check the URL.');
    if (run.status !== 'failed' && run.status !== 'capped') {
      return conflict(`Only a failed or capped run can retry. This run is ${run.status}.`);
    }
    const [profile, budgetRows, runsToday] = await Promise.all([
      getProfile(sb, ownerId),
      getBudgetRows(sb),
      countRunsToday(sb, ownerId),
    ]);
    const caps = mergeCaps(budgetRows, profile);
    const quota = checkQuota(runsToday, caps.daily_run_quota);
    if (!quota.allowed) {
      return tooMany(`Daily run quota reached (${quota.used} of ${quota.limit} runs today). Runs reset at UTC midnight.`);
    }
    const tokenQuota = checkQuota(tokensUsedToday(budgetRows), caps.per_day_tokens);
    if (!tokenQuota.allowed) {
      return tooMany(`Day token cap reached (${tokenQuota.used} of ${tokenQuota.limit} tokens today). Raise it in Settings or wait for UTC midnight.`);
    }
    const config = runConfigFromEnv();
    const { data, error: insertError } = await sb
      .from('runs')
      .insert({
        owner_id: ownerId,
        iteration_id: null,
        playbook_id: run.playbook_id,
        task_set_id: run.task_set_id,
        split: run.split,
        status: 'queued',
        is_public: false,
        model: config.model,
        temperature: config.temperature,
        seed: config.seed,
      })
      .select(RUN_FIELDS)
      .single();
    if (insertError) throw insertError;
    log('run.retried', { run_id: data.id, retry_of: run.id, split: data.split });
    const versions = await fetchPlaybookVersions(sb, [data.playbook_id]);
    return json({ run: serializeRun(data, versions.get(data.playbook_id) ?? null) }, 201);
  } catch (e) {
    logError('runs.retry_failed', e, {});
    return internal();
  }
}
