import { json, badRequest, unauthorized, notFound, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUserId } from '@/lib/auth';
import { isVersion } from '@/lib/validate';
import { REVISION_FIELDS, PLAYBOOK_FIELDS, serializeRevision, serializePlaybook } from '@/lib/serialize';
import { logError } from '@/lib/log';

// GET /api/revisions/[version]: one revision with the diff inputs, owner
// only. Returns the revision, its playbook, and the parent playbook, plus
// delta_text / full_text / parent_full_text at the top level so the diff
// view needs no digging.
export async function GET(request, ctx) {
  const sb = service();
  if (!sb) return unconfigured();
  const ownerId = await sessionUserId(request);
  if (!ownerId) return unauthorized();
  const { version } = await ctx.params;
  if (!isVersion(version)) return badRequest('That version label is not valid. Check the URL.');
  try {
    const { data: playbook, error: playbookError } = await sb
      .from('playbooks')
      .select(PLAYBOOK_FIELDS)
      .eq('version', version)
      .maybeSingle();
    if (playbookError) throw playbookError;
    if (!playbook) return notFound('No revision at that version. Check the URL.');

    const { data: revision, error: revisionError } = await sb
      .from('revisions')
      .select(REVISION_FIELDS)
      .eq('playbook_id', playbook.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (revisionError) throw revisionError;

    let parent = null;
    if (playbook.parent_id) {
      const { data, error } = await sb
        .from('playbooks')
        .select(PLAYBOOK_FIELDS)
        .eq('id', playbook.parent_id)
        .maybeSingle();
      if (error) throw error;
      parent = data || null;
    }

    return json({
      revision: revision ? serializeRevision(revision, playbook.version) : null,
      playbook: serializePlaybook(playbook),
      parent: parent ? serializePlaybook(parent) : null,
      delta_text: revision ? revision.delta_text : null,
      full_text: playbook.full_text,
      parent_full_text: parent ? parent.full_text : null,
    });
  } catch (e) {
    logError('revisions.get_failed', e, {});
    return internal();
  }
}
