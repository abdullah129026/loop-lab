import { json, badRequest, unauthorized, notFound, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUserId } from '@/lib/auth';
import { isUuid } from '@/lib/validate';
import { RUN_FIELDS, serializeRun, fetchAttempts, fetchProvenance } from '@/lib/serialize';
import { logError } from '@/lib/log';

// GET /api/runs/[id]: run plus attempts. Public when is_public (the demo
// run), otherwise owner only. A signed-in non-owner gets 404, so the
// response never confirms a private run exists.
export async function GET(request, ctx) {
  const sb = service();
  if (!sb) return unconfigured();
  const { id } = await ctx.params;
  if (!isUuid(id)) return badRequest('That run id is not valid. Check the URL.');
  try {
    const { data: run, error } = await sb
      .from('runs')
      .select(RUN_FIELDS)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!run) return notFound('No run at that id. Check the URL.');
    if (!run.is_public) {
      const ownerId = await sessionUserId(request);
      if (!ownerId) return unauthorized();
      if (run.owner_id !== ownerId) return notFound('No run at that id. Check the URL.');
    }
    const [attempts, provenance] = await Promise.all([
      fetchAttempts(sb, run.id),
      fetchProvenance(sb, run),
    ]);
    return json({
      run: serializeRun(run, provenance.playbook_version),
      attempts,
      provenance,
    });
  } catch (e) {
    logError('runs.get_failed', e, {});
    return internal();
  }
}
