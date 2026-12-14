import { json, unauthorized, notFound, unconfigured, internal } from '@/lib/http';
import { service } from '@/lib/supabase';
import { sessionUserId } from '@/lib/auth';
import { serializePlaybook, currentPlaybook } from '@/lib/serialize';
import { logError } from '@/lib/log';

// GET /api/playbook: the current playbook, meaning the latest kept
// revision's text (the baseline before any iteration). Owner only, the
// full text never goes public.
export async function GET(request) {
  const sb = service();
  if (!sb) return unconfigured();
  const ownerId = await sessionUserId(request);
  if (!ownerId) return unauthorized();
  try {
    const playbook = await currentPlaybook(sb);
    if (!playbook) return notFound('No playbook yet. Seed the baseline playbook first.');
    return json({ playbook: serializePlaybook(playbook) });
  } catch (e) {
    logError('playbook.get_failed', e, {});
    return internal();
  }
}
