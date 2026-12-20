import test from 'node:test';
import assert from 'node:assert/strict';
import { isEmail, isUuid, isSplit, isVersion, isSafeNext, isIntInRange } from '../src/lib/validate.js';
import {
  CAP_DEFAULTS, validateCaps, mergeCaps, checkQuota,
  tokensUsedToday, startOfDayUtc, isTodayUtc, runConfigFromEnv,
} from '../src/lib/caps.js';
import { json, err, badRequest, unauthorized, unconfigured } from '../src/lib/http.js';
import {
  serializeRun, serializeAttempt, serializePublicRevision,
  groupRunsByRevision, toCsv, runExportCsv,
} from '../src/lib/serialize.js';

test('validate: email, uuid, split, version', () => {
  assert.equal(isEmail('a@example.com'), true);
  assert.equal(isEmail('a@example'), false);
  assert.equal(isEmail(''), false);
  assert.equal(isEmail(null), false);
  assert.equal(isUuid('123e4567-e89b-12d3-a456-426614174000'), true);
  assert.equal(isUuid('r-014'), false);
  assert.equal(isSplit('train'), true);
  assert.equal(isSplit('test'), true);
  assert.equal(isSplit('holdout'), false);
  assert.equal(isVersion('v0'), true);
  assert.equal(isVersion('r3'), true);
  assert.equal(isVersion('../etc'), false);
  assert.equal(isIntInRange(3, 1, 10), true);
  assert.equal(isIntInRange(3.5, 1, 10), false);
});

test('validate: next param stays same-origin', () => {
  assert.equal(isSafeNext('/dashboard'), true);
  assert.equal(isSafeNext('/runs/abc'), true);
  assert.equal(isSafeNext('//evil.example'), false);
  assert.equal(isSafeNext('https://evil.example'), false);
  assert.equal(isSafeNext('/\\evil'), false);
  assert.equal(isSafeNext(null), false);
});

test('http: one error shape everywhere', async () => {
  const res = badRequest('split must be train, val, or test.');
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), {
    error: { code: 'bad_request', message: 'split must be train, val, or test.' },
  });
  assert.equal(unauthorized().status, 401);
  assert.equal(unconfigured().status, 503);
  assert.equal(err('quota_exceeded', 'nope', 429).status, 429);
  const ok = json({ groups: [] }, 201);
  assert.equal(ok.status, 201);
  assert.deepEqual(await ok.json(), { groups: [] });
});

test('caps: defaults match the Dec 14 token decision', () => {
  assert.deepEqual(CAP_DEFAULTS, {
    per_run_tokens: 60000,
    per_iteration_tokens: 120000,
    per_day_tokens: 200000,
    iterations_per_day: 3,
    daily_run_quota: 12,
  });
});

test('caps: validateCaps accepts subsets, rejects out of range', () => {
  assert.deepEqual(validateCaps({ per_day_tokens: 150000 }), {
    ok: true,
    values: { per_day_tokens: 150000 },
  });
  assert.equal(validateCaps({ iterations_per_day: 3 }).ok, true);
  assert.equal(validateCaps({ per_run_tokens: 0 }).ok, false);
  assert.equal(validateCaps({ per_run_tokens: 60000.5 }).ok, false);
  assert.equal(validateCaps({ iterations_per_day: 11 }).ok, false);
  assert.equal(validateCaps({}).ok, false);
  assert.equal(validateCaps(null).ok, false);
  assert.equal(validateCaps({ unknown_field: 5 }).ok, false);
});

test('caps: mergeCaps lets budget rows and profile win over defaults', () => {
  const rows = [
    { scope: 'day', token_cap: 180000, window_start: '2026-12-13T00:00:00Z' },
    { scope: 'day', token_cap: 150000, window_start: '2026-12-14T00:00:00Z' },
    { scope: 'run', token_cap: 50000, window_start: '2026-12-14T00:00:00Z' },
  ];
  const caps = mergeCaps(rows, { iterations_per_day: 2, daily_run_quota: 12 });
  assert.equal(caps.per_day_tokens, 150000); // latest window wins
  assert.equal(caps.per_run_tokens, 50000);
  assert.equal(caps.per_iteration_tokens, 120000); // default fills the gap
  assert.equal(caps.iterations_per_day, 2);
  assert.deepEqual(mergeCaps([], null), CAP_DEFAULTS);
});

test('caps: quota check at and past the limit', () => {
  assert.deepEqual(checkQuota(11, 12), { allowed: true, used: 11, limit: 12, remaining: 1 });
  assert.equal(checkQuota(12, 12).allowed, false);
  assert.equal(checkQuota(13, 12).remaining, 0);
  assert.equal(checkQuota(null, 3).allowed, true);
});

test('caps: tokens used today only counts the current UTC window', () => {
  const now = new Date('2026-12-14T16:00:00Z');
  assert.equal(startOfDayUtc(now), '2026-12-14T00:00:00.000Z');
  assert.equal(isTodayUtc('2026-12-14', now), true);
  assert.equal(isTodayUtc('2026-12-13T00:00:00Z', now), false);
  const today = [{ scope: 'day', used_tokens: 42000, window_start: '2026-12-14T00:00:00Z' }];
  assert.equal(tokensUsedToday(today, now), 42000);
  const stale = [{ scope: 'day', used_tokens: 199000, window_start: '2026-12-13T00:00:00Z' }];
  assert.equal(tokensUsedToday(stale, now), 0);
  assert.equal(tokensUsedToday([], now), 0);
});

test('caps: run config pins the Groq model by default', () => {
  assert.deepEqual(runConfigFromEnv({}), {
    model: 'openai/gpt-oss-120b',
    temperature: 0.2,
    seed: 42,
  });
  assert.equal(runConfigFromEnv({ LLM_MODEL: 'other', LLM_TEMPERATURE: '0.2', RUN_SEED: '7' }).seed, 7);
});

test('serialize: run drops owner_id, attempt gains task_title', () => {
  const run = serializeRun({ id: 'r1', owner_id: 'u1', split: 'val' }, 'v2');
  assert.equal(run.owner_id, undefined);
  assert.equal(run.playbook_version, 'v2');
  const attempt = serializeAttempt({ id: 'a1', task_id: 't1', tasks: { title: 'Two sum' } });
  assert.equal(attempt.task_title, 'Two sum');
  assert.equal(attempt.tasks, undefined);
  assert.equal(serializeAttempt({ id: 'a2' }).task_title, null);
});

test('serialize: public revision never carries delta_text', () => {
  const pub = serializePublicRevision(
    { status: 'dropped', gain: -1, noise_at_decision: 2, drop_reason: 'gain inside noise', leak_check_passed: true, canary_hit: false, delta_text: 'secret playbook text', created_at: '2026-12-14' },
    'v3',
  );
  assert.equal(pub.version, 'v3');
  assert.equal(pub.delta_text, undefined);
  assert.equal(JSON.stringify(pub).includes('secret'), false);
});

test('serialize: runs group by revision, latest group first', () => {
  const runs = [
    { id: 'r3', playbook_id: 'p2', owner_id: 'u1' },
    { id: 'r2', playbook_id: 'p1', owner_id: 'u1' },
    { id: 'r1', playbook_id: 'p2', owner_id: 'u1' },
  ];
  const groups = groupRunsByRevision(runs, new Map([['p1', 'v0'], ['p2', 'v1']]));
  assert.equal(groups.length, 2);
  assert.equal(groups[0].version, 'v1');
  assert.deepEqual(groups[0].runs.map((r) => r.id), ['r3', 'r1']);
  assert.equal(groups[1].version, 'v0');
  assert.deepEqual(groupRunsByRevision([], new Map()), []);
});

test('csv: quoting follows RFC 4180', () => {
  const csv = toCsv(['a', 'b'], [['x,y', 'he said "hi"'], ['line\nbreak', null]]);
  assert.equal(csv, 'a,b\r\n"x,y","he said ""hi"""\r\n"line\nbreak",\r\n');
});

test('csv: run export names the run and provenance, one row per attempt', () => {
  const csv = runExportCsv(
    { id: 'run-1', split: 'val', status: 'done', model: 'openai/gpt-oss-120b', temperature: 0, seed: 42 },
    [
      { task_id: 't1', task_title: 'Two sum', status: 'pass', failing_tests: [], grade_reason: 'all tests pass', steps: 3, tokens_used: 900, duration_s: 12, transcript_ref: 'run-1/t1.json' },
      { task_id: 't2', task_title: 'Sort, stable', status: 'fail', failing_tests: ['test_a', 'test_b'], grade_reason: '2 failing', steps: 10, tokens_used: 8000, duration_s: 60, transcript_ref: null, failure_excerpt: 'assert 1 == 2' },
    ],
    { playbook_version: 'v1', playbook_hash: 'abc', task_set_version: 'v1', task_set_hash: 'def' },
  );
  const lines = csv.split('\r\n');
  assert.match(lines[0], /^# loop-lab run run-1 /);
  assert.match(lines[0], /playbook_hash=abc/);
  assert.match(lines[1], /^task_id,task_title,status,/);
  assert.match(lines[3], /"Sort, stable",fail,test_a;test_b/);
});
