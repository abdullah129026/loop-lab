import { connection } from 'next/server';
import { json, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import {
  RUN_FIELDS, PUBLIC_REVISION_FIELDS,
  serializeRun, serializePublicRevision,
  fetchAttempts, fetchProvenance, fetchPlaybookVersions,
} from '@/lib/serialize';
import { logError } from '@/lib/log';

// GET /api/demo: the landing page payload. The demo revision's public
// runs, latest per split (train, val, test), each with attempts, plus
// public revision summaries. A run is one revision on one split, so
// the landing aggregates three runs of the same revision
// (DESIGN-COPY 4.1). `run` stays the latest public run for callers
// that only need one. Public, no session needed. Returns run: null
// until a demo run exists, so the landing shows its honest
// placeholder instead of invented numbers.
export async function GET() {
  await connection(); // per-request data, never prerendered
  const sb = service();
  if (!sb) return unconfigured();
  try {
    const [{ data: publicRuns, error: runError }, { data: revisions, error: revError }] =
      await Promise.all([
        sb
          .from('runs')
          .select(RUN_FIELDS)
          .eq('is_public', true)
          .order('created_at', { ascending: false })
          .limit(30),
        sb
          .from('revisions')
          .select(PUBLIC_REVISION_FIELDS)
          .order('created_at', { ascending: false })
          .limit(100),
      ]);
    if (runError) throw runError;
    if (revError) throw revError;

    const versions = await fetchPlaybookVersions(sb, (revisions || []).map((r) => r.playbook_id));
    const publicRevisions = (revisions || []).map((r) =>
      serializePublicRevision(r, versions.get(r.playbook_id) ?? null),
    );
    const latest = (publicRuns || [])[0] || null;
    if (!latest) {
      return json({ run: null, runs: [], attempts: [], provenance: null, revisions: publicRevisions });
    }

    // Same revision only, latest run per split, in split order.
    const bySplit = new Map();
    for (const run of publicRuns) {
      if (run.playbook_id !== latest.playbook_id) continue;
      if (!bySplit.has(run.split)) bySplit.set(run.split, run);
    }
    const splitRuns = ['train', 'val', 'test']
      .map((split) => bySplit.get(split))
      .filter(Boolean);

    const runs = await Promise.all(
      splitRuns.map(async (run) => {
        const [attempts, provenance] = await Promise.all([
          fetchAttempts(sb, run.id),
          fetchProvenance(sb, run),
        ]);
        return {
          run: serializeRun(run, provenance.playbook_version),
          attempts,
          provenance,
        };
      }),
    );
    const headline = runs.find((r) => r.run.id === latest.id) || runs[0];
    return json({
      run: headline.run,
      runs,
      attempts: headline.attempts,
      provenance: headline.provenance,
      revisions: publicRevisions,
    });
  } catch (e) {
    logError('demo.get_failed', e, {});
    return internal();
  }
}
