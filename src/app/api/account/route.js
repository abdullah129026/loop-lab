import { json, err, unauthorized, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUser } from '@/lib/auth';
import { readJson } from '@/lib/validate';
import { RUN_FIELDS, serializeRun, serializeAttempt, ATTEMPT_FIELDS } from '@/lib/serialize';
import { log, logError } from '@/lib/log';

// GET /api/account: export everything the account owns as one JSON file:
// profile, runs, attempts, reflections, budgets, iterations, events.
// Transcript bodies are never exported, only their references.
export async function GET(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const user = await sessionUser(request);
  if (!user) return unauthorized();
  try {
    const { data: profile, error: profileError } = await sb
      .from('profiles')
      .select('id, email, daily_run_quota, iterations_per_day, created_at')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;

    const { data: runs, error: runsError } = await sb
      .from('runs')
      .select(RUN_FIELDS)
      .eq('owner_id', user.id)
      .order('created_at', { ascending: true });
    if (runsError) throw runsError;
    const runIds = (runs || []).map((r) => r.id);

    let attempts = [];
    let reflections = [];
    if (runIds.length > 0) {
      const { data, error } = await sb
        .from('attempts')
        .select(ATTEMPT_FIELDS)
        .in('run_id', runIds)
        .order('created_at', { ascending: true });
      if (error) throw error;
      attempts = (data || []).map(serializeAttempt);
      const ref = await sb
        .from('reflections')
        .select('id, run_id, failure_cluster, lesson_text, created_at')
        .in('run_id', runIds)
        .order('created_at', { ascending: true });
      if (ref.error) throw ref.error;
      reflections = ref.data || [];
    }

    const [budgets, iterations, events] = await Promise.all([
      sb.from('budgets').select('id, scope, token_cap, usd_cap, used_tokens, used_usd, window_start'),
      sb.from('iterations').select('*').eq('owner_id', user.id).order('created_at', { ascending: true }),
      sb.from('events').select('id, name, properties, created_at').eq('user_id', user.id).order('created_at', { ascending: true }),
    ]);
    if (budgets.error) throw budgets.error;
    if (iterations.error) throw iterations.error;
    if (events.error) throw events.error;

    const body = {
      exported_at: new Date().toISOString(),
      profile: profile || { id: user.id, email: user.email, daily_run_quota: 12 },
      runs: (runs || []).map((r) => serializeRun(r)),
      attempts,
      reflections,
      budgets: budgets.data || [],
      iterations: iterations.data || [],
      events: events.data || [],
    };
    const date = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(body, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="loop-lab-export-${date}.json"`,
      },
    });
  } catch (e) {
    logError('account.export_failed', e, {});
    return internal();
  }
}

// DELETE /api/account: typed DELETE, enforced server-side. Removes the
// profile, runs, attempts, reflections, budgets, events, iterations, and
// transcript files, then the auth user. The audit line is written before
// any row goes, so a crash mid-delete still leaves a record. No email and
// no content in the log, counts only.
export async function DELETE(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const user = await sessionUser(request);
  if (!user) return unauthorized();
  const body = (await readJson(request)) || {};
  if (body.confirm !== 'DELETE') {
    return err('bad_request', 'Type DELETE exactly, in capitals, to confirm.', 400);
  }
  try {
    const { data: runs, error: runsError } = await sb
      .from('runs')
      .select('id')
      .eq('owner_id', user.id);
    if (runsError) throw runsError;
    const runIds = (runs || []).map((r) => r.id);

    let transcriptRefs = [];
    let attemptCount = 0;
    let reflectionCount = 0;
    if (runIds.length > 0) {
      const { data: attempts, error } = await sb
        .from('attempts')
        .select('id, transcript_ref')
        .in('run_id', runIds);
      if (error) throw error;
      attemptCount = (attempts || []).length;
      transcriptRefs = (attempts || []).map((a) => a.transcript_ref).filter(Boolean);
      const ref = await sb
        .from('reflections')
        .select('id', { count: 'exact', head: true })
        .in('run_id', runIds);
      if (ref.error) throw ref.error;
      reflectionCount = ref.count || 0;
    }

    log('account.delete_started', {
      user_id: user.id,
      runs: runIds.length,
      attempts: attemptCount,
      reflections: reflectionCount,
      transcripts: transcriptRefs.length,
    });

    if (runIds.length > 0) {
      const delAttempts = await sb.from('attempts').delete().in('run_id', runIds);
      if (delAttempts.error) throw delAttempts.error;
      const delReflections = await sb.from('reflections').delete().in('run_id', runIds);
      if (delReflections.error) throw delReflections.error;
    }
    const delEvents = await sb.from('events').delete().eq('user_id', user.id);
    if (delEvents.error) throw delEvents.error;
    const delIterations = await sb.from('iterations').delete().eq('owner_id', user.id);
    if (delIterations.error) throw delIterations.error;
    const delRuns = await sb.from('runs').delete().eq('owner_id', user.id);
    if (delRuns.error) throw delRuns.error;
    // Budgets are global in v1 (single user), so the account delete takes
    // them too. Playbooks, revisions, and task sets stay: they are the
    // loop record, not account data.
    const delBudgets = await sb.from('budgets').delete().neq('scope', '');
    if (delBudgets.error) throw delBudgets.error;
    const delProfile = await sb.from('profiles').delete().eq('id', user.id);
    if (delProfile.error) throw delProfile.error;

    // Transcript files go after the rows commit. A failure here is logged
    // with the refs count, never silently dropped.
    if (transcriptRefs.length > 0) {
      const { error: storageError } = await sb.storage.from('transcripts').remove(transcriptRefs);
      if (storageError) {
        logError('account.delete_transcripts_failed', storageError, { transcripts: transcriptRefs.length });
      }
    }

    const { error: authError } = await sb.auth.admin.deleteUser(user.id);
    if (authError) {
      logError('account.delete_auth_failed', authError, { user_id: user.id });
      return internal('Your data was removed but the sign-in account could not be deleted. Try again.');
    }
    log('account.deleted', { user_id: user.id, runs: runIds.length });
    return json({ deleted: true });
  } catch (e) {
    logError('account.delete_failed', e, { user_id: user.id });
    return internal();
  }
}
