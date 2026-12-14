import { connection } from 'next/server';
import { json, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { PUBLIC_REVISION_FIELDS, serializePublicRevision, fetchPlaybookVersions } from '@/lib/serialize';
import { logError } from '@/lib/log';

// GET /api/revisions/public: summary fields only, for the landing hero
// verdict and failure cases. No delta_text, no playbook text: the numbers
// are the public claim, the playbook stays owner-only.
export async function GET() {
  await connection(); // per-request data, never prerendered
  const sb = service();
  if (!sb) return unconfigured();
  try {
    const { data, error } = await sb
      .from('revisions')
      .select(PUBLIC_REVISION_FIELDS)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    const versions = await fetchPlaybookVersions(sb, (data || []).map((r) => r.playbook_id));
    return json({
      revisions: (data || []).map((r) => serializePublicRevision(r, versions.get(r.playbook_id) ?? null)),
    });
  } catch (e) {
    logError('revisions.public_failed', e, {});
    return internal();
  }
}
