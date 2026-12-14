import { connection } from 'next/server';
import { json, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import {
  RUN_FIELDS, PUBLIC_REVISION_FIELDS,
  serializeRun, serializePublicRevision,
  fetchAttempts, fetchProvenance, fetchPlaybookVersions,
} from '@/lib/serialize';
import { logError } from '@/lib/log';

// GET /api/demo: the landing page payload. Latest public run with its
// attempts, plus public revision summaries. Public, no session needed.
// Returns run: null until a demo run exists, so the landing can show its
// honest placeholder instead of invented numbers.
export async function GET() {
  await connection(); // per-request data, never prerendered
  const sb = service();
  if (!sb) return unconfigured();
  try {
    const [{ data: run, error: runError }, { data: revisions, error: revError }] = await Promise.all([
      sb
        .from('runs')
        .select(RUN_FIELDS)
        .eq('is_public', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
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
    if (!run) return json({ run: null, attempts: [], provenance: null, revisions: publicRevisions });

    const [attempts, provenance] = await Promise.all([
      fetchAttempts(sb, run.id),
      fetchProvenance(sb, run),
    ]);
    return json({
      run: serializeRun(run, provenance.playbook_version),
      attempts,
      provenance,
      revisions: publicRevisions,
    });
  } catch (e) {
    logError('demo.get_failed', e, {});
    return internal();
  }
}
