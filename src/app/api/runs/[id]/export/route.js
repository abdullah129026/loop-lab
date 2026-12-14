import { badRequest, unauthorized, notFound, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUserId } from '@/lib/auth';
import { isUuid } from '@/lib/validate';
import { RUN_FIELDS, serializeRun, fetchAttempts, fetchProvenance, runExportCsv } from '@/lib/serialize';
import { logError } from '@/lib/log';

// GET /api/runs/[id]/export?format=json|csv: download one run with its
// attempts and provenance. Owner or public, same boundary as run detail.
// Transcript bodies are never exported, only their references.
export async function GET(request, ctx) {
  const sb = service();
  if (!sb) return unconfigured();
  const { id } = await ctx.params;
  if (!isUuid(id)) return badRequest('That run id is not valid. Check the URL.');
  const format = new URL(request.url).searchParams.get('format') || 'json';
  if (format !== 'json' && format !== 'csv') {
    return badRequest('format must be json or csv.');
  }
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
    const filename = `loop-lab-run-${run.id}.${format}`;
    if (format === 'csv') {
      return new Response(runExportCsv(run, attempts, provenance), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      });
    }
    return new Response(
      JSON.stringify({ run: serializeRun(run, provenance.playbook_version), attempts, provenance }, null, 2),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
        },
      },
    );
  } catch (e) {
    logError('runs.export_failed', e, {});
    return internal();
  }
}
