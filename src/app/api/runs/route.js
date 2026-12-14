import { json, badRequest, unauthorized, unconfigured, conflict, tooMany, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUserId } from '@/lib/auth';
import { isSplit, isUuid, readJson } from '@/lib/validate';
import {
  mergeCaps, checkQuota, tokensUsedToday, runConfigFromEnv,
  getProfile, getBudgetRows, countRunsToday,
} from '@/lib/caps';
import {
  RUN_FIELDS, groupRunsByRevision, serializeRun,
  fetchPlaybookVersions, currentPlaybook, latestTaskSet,
} from '@/lib/serialize';
import { log, logError } from '@/lib/log';

// GET /api/runs: the owner's runs grouped by revision, latest group first.
// The dashboard carries this list; there is no separate runs page.
export async function GET(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const ownerId = await sessionUserId(request);
  if (!ownerId) return unauthorized();
  try {
    const { data, error } = await sb
      .from('runs')
      .select(RUN_FIELDS)
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    const versions = await fetchPlaybookVersions(sb, (data || []).map((r) => r.playbook_id));
    return json({ groups: groupRunsByRevision(data || [], versions) });
  } catch (e) {
    logError('runs.list_failed', e, {});
    return internal();
  }
}

// POST /api/runs: enqueue one replay. Body {split, playbook_id?}. Without
// a playbook_id the current (latest kept) playbook runs; with one, that
// revision replays. The worker claims the queued row; this route never
// calls the LLM. Enforces the daily run quota and the day token cap.
export async function POST(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const ownerId = await sessionUserId(request);
  if (!ownerId) return unauthorized();
  const body = await readJson(request);
  if (!body) return badRequest('Send a JSON body with split (train, val, or test).');
  if (!isSplit(body.split)) return badRequest('split must be train, val, or test.');
  if (body.playbook_id !== undefined && body.playbook_id !== null && !isUuid(body.playbook_id)) {
    return badRequest('playbook_id must be a playbook id, or left out for the current playbook.');
  }
  if (body.task_set_id !== undefined && body.task_set_id !== null && !isUuid(body.task_set_id)) {
    return badRequest('task_set_id must be a task set id, or left out for the latest set.');
  }
  try {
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

    let playbookId = body.playbook_id || null;
    if (!playbookId) {
      const current = await currentPlaybook(sb);
      if (!current) return conflict('No playbook yet. Seed the baseline playbook before enqueueing a run.');
      playbookId = current.id;
    }
    let taskSetId = body.task_set_id || null;
    if (!taskSetId) {
      const taskSet = await latestTaskSet(sb);
      if (!taskSet) return conflict('No task set yet. Seed the task set before enqueueing a run.');
      taskSetId = taskSet.id;
    }

    const config = runConfigFromEnv();
    const { data, error } = await sb
      .from('runs')
      .insert({
        owner_id: ownerId,
        iteration_id: null,
        playbook_id: playbookId,
        task_set_id: taskSetId,
        split: body.split,
        status: 'queued',
        is_public: false,
        model: config.model,
        temperature: config.temperature,
        seed: config.seed,
      })
      .select(RUN_FIELDS)
      .single();
    if (error) throw error;
    log('run.enqueued', { run_id: data.id, split: data.split });
    const versions = await fetchPlaybookVersions(sb, [data.playbook_id]);
    return json({ run: serializeRun(data, versions.get(data.playbook_id) ?? null) }, 201);
  } catch (e) {
    logError('runs.enqueue_failed', e, {});
    return internal();
  }
}
