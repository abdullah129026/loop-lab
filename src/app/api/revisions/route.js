import { json, unauthorized, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUserId } from '@/lib/auth';
import { REVISION_FIELDS, serializeRevision, fetchPlaybookVersions } from '@/lib/serialize';
import { logError } from '@/lib/log';

// GET /api/revisions: every revision, newest first, owner only. Version
// comes from the revision's playbook (revisions carry no version field).
export async function GET(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const ownerId = await sessionUserId(request);
  if (!ownerId) return unauthorized();
  try {
    const { data, error } = await sb
      .from('revisions')
      .select(REVISION_FIELDS)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    const versions = await fetchPlaybookVersions(sb, (data || []).map((r) => r.playbook_id));
    return json({
      revisions: (data || []).map((r) => serializeRevision(r, versions.get(r.playbook_id) ?? null)),
    });
  } catch (e) {
    logError('revisions.list_failed', e, {});
    return internal();
  }
}
