// Row shapes the frontend reads. Field names are the DESIGN-COPY section 16
// contract: this module may add fields, never rename them. Select lists
// live here too, so no route can accidentally pull a test body, a canary,
// or a prompt hash into a response.

export const RUN_FIELDS =
  'id, owner_id, iteration_id, playbook_id, task_set_id, split, status, halt_reason, ' +
  'is_public, model, model_version, temperature, seed, pass_count, task_count, ' +
  'pass_rate, wilson_low, wilson_high, ' +
  'started_at, finished_at, tokens_used, cost_usd, duration_s, created_at';

// Attempts join tasks for the title only. Test bodies never leave the
// sandbox and the seed file, so they are not even selected here.
export const ATTEMPT_FIELDS =
  'id, run_id, task_id, status, failing_tests, failure_excerpt, grade_reason, ' +
  'first_wrong_step, steps, tokens_used, duration_s, transcript_ref, started_at, created_at, ' +
  'tasks(title)';

export const REVISION_FIELDS =
  'id, playbook_id, delta_text, based_on_run_id, status, drop_reason, noise_at_decision, ' +
  'gain, intervals, leak_check_passed, canary_hit, run_config, created_at';

// Public revision summaries for the landing page. No delta_text: the
// playbook text is owner-only, the verdict numbers are the public claim.
export const PUBLIC_REVISION_FIELDS =
  'id, playbook_id, status, drop_reason, noise_at_decision, gain, ' +
  'leak_check_passed, canary_hit, created_at';

export const PLAYBOOK_FIELDS = 'id, version, full_text, content_hash, parent_id, created_at';

export function serializeRun(row, playbookVersion) {
  if (!row) return null;
  const run = { ...row };
  delete run.owner_id; // ownership is checked server-side, not shipped
  if (playbookVersion !== undefined) run.playbook_version = playbookVersion;
  return run;
}

export function serializeAttempt(row) {
  if (!row) return null;
  const { tasks, ...attempt } = row;
  attempt.task_title = tasks && tasks.title ? tasks.title : null;
  return attempt;
}

export function serializeRevision(row, version) {
  if (!row) return null;
  return { ...row, version: version ?? null };
}

export function serializePublicRevision(row, version) {
  if (!row) return null;
  return {
    version: version ?? null,
    status: row.status,
    gain: row.gain,
    noise_at_decision: row.noise_at_decision,
    drop_reason: row.drop_reason,
    leak_check_passed: row.leak_check_passed,
    canary_hit: row.canary_hit,
    created_at: row.created_at,
  };
}

export function serializePlaybook(row) {
  if (!row) return null;
  return {
    id: row.id,
    version: row.version,
    full_text: row.full_text,
    content_hash: row.content_hash,
    parent_id: row.parent_id,
    created_at: row.created_at,
  };
}

// Dashboard list: runs grouped by revision, latest group first. Runs arrive
// newest first, so the first run seen for a playbook sets the group order.
export function groupRunsByRevision(runs, versionByPlaybookId) {
  const groups = [];
  const byPlaybook = new Map();
  for (const run of runs || []) {
    let group = byPlaybook.get(run.playbook_id);
    if (!group) {
      group = {
        version: versionByPlaybookId.get(run.playbook_id) ?? null,
        playbook_id: run.playbook_id,
        runs: [],
      };
      byPlaybook.set(run.playbook_id, group);
      groups.push(group);
    }
    group.runs.push(serializeRun(run, group.version));
  }
  return groups;
}

// RFC-4180 CSV builder, one shared function so quoting is the same in
// every export. No dependency.
function csvCell(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\n\r]/.test(text)) return '"' + text.replaceAll('"', '""') + '"';
  return text;
}

export function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  return lines.join('\r\n') + '\r\n';
}

export const ATTEMPT_CSV_HEADERS = [
  'task_id', 'task_title', 'status', 'failing_tests', 'grade_reason',
  'first_wrong_step', 'steps', 'tokens_used', 'duration_s',
  'transcript_ref', 'failure_excerpt',
];

// Run export CSV: a provenance comment line naming the run, then one row
// per attempt. Transcript bodies are never exported, only references.
export function runExportCsv(run, attempts, provenance) {
  const p = provenance || {};
  const head =
    `# loop-lab run ${run.id} split=${run.split} status=${run.status} ` +
    `playbook_version=${p.playbook_version ?? ''} playbook_hash=${p.playbook_hash ?? ''} ` +
    `task_set_version=${p.task_set_version ?? ''} task_set_hash=${p.task_set_hash ?? ''} ` +
    `model=${run.model ?? ''} temperature=${run.temperature ?? ''} seed=${run.seed ?? ''}`;
  const rows = (attempts || []).map((a) => [
    a.task_id,
    a.task_title,
    a.status,
    Array.isArray(a.failing_tests) ? a.failing_tests.join(';') : a.failing_tests,
    a.grade_reason,
    a.first_wrong_step,
    a.steps,
    a.tokens_used,
    a.duration_s,
    a.transcript_ref,
    a.failure_excerpt,
  ]);
  return head + '\r\n' + toCsv(ATTEMPT_CSV_HEADERS, rows);
}

// Shared reads. Each throws on a database error; routes catch and 500.

export async function fetchAttempts(sb, runId) {
  const { data, error } = await sb
    .from('attempts')
    .select(ATTEMPT_FIELDS)
    .eq('run_id', runId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data || []).map(serializeAttempt);
}

export async function fetchPlaybookVersions(sb, playbookIds) {
  const ids = [...new Set((playbookIds || []).filter(Boolean))];
  const map = new Map();
  if (ids.length === 0) return map;
  const { data, error } = await sb.from('playbooks').select('id, version').in('id', ids);
  if (error) throw error;
  for (const row of data || []) map.set(row.id, row.version);
  return map;
}

export async function fetchProvenance(sb, run) {
  const provenance = {
    playbook_version: null,
    playbook_hash: null,
    task_set_version: null,
    task_set_hash: null,
    model: run.model,
    model_version: run.model_version,
    temperature: run.temperature,
    seed: run.seed,
  };
  if (run.playbook_id) {
    const { data, error } = await sb
      .from('playbooks')
      .select('version, content_hash')
      .eq('id', run.playbook_id)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      provenance.playbook_version = data.version;
      provenance.playbook_hash = data.content_hash;
    }
  }
  if (run.task_set_id) {
    const { data, error } = await sb
      .from('task_sets')
      .select('version, content_hash')
      .eq('id', run.task_set_id)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      provenance.task_set_version = data.version;
      provenance.task_set_hash = data.content_hash;
    }
  }
  return provenance;
}

// Current playbook: the latest kept revision's playbook. Before any
// iteration runs there is no revision yet, so fall back to the newest
// playbook row (the baseline).
export async function currentPlaybook(sb) {
  const { data: kept, error: keptError } = await sb
    .from('revisions')
    .select('playbook_id, created_at')
    .eq('status', 'kept')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (keptError) throw keptError;
  if (kept && kept.playbook_id) {
    const { data, error } = await sb
      .from('playbooks')
      .select(PLAYBOOK_FIELDS)
      .eq('id', kept.playbook_id)
      .maybeSingle();
    if (error) throw error;
    if (data) return data;
  }
  const { data, error } = await sb
    .from('playbooks')
    .select(PLAYBOOK_FIELDS)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function latestTaskSet(sb) {
  const { data, error } = await sb
    .from('task_sets')
    .select('id, version, content_hash, created_at')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}
