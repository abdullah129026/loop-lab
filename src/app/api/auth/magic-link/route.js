import { json, badRequest, unconfigured } from '@/lib/http';
import { serverClient } from '@/lib/supabase';
import { isEmail, isSafeNext, readJson } from '@/lib/validate';
import { logError } from '@/lib/log';

// POST /api/auth/magic-link: send a Supabase magic link. Sign-up is closed
// in v1, so shouldCreateUser is false and only the existing account can
// sign in. The response is generic either way: it never says whether the
// address has an account.
export async function POST(request) {
  const sb = serverClient(request);
  if (!sb) return unconfigured('Sign-in is not connected yet.');
  const body = await readJson(request);
  if (!body || !isEmail(body.email)) {
    return badRequest('Enter an email address in the format you@example.com.');
  }
  const origin = new URL(request.url).origin;
  const next = isSafeNext(body.next) ? body.next : '/dashboard';
  const { error } = await sb.auth.signInWithOtp({
    email: body.email.trim(),
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) logError('auth.magic_link_failed', error, {});
  return json({ sent: true });
}
