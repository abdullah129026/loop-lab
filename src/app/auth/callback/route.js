import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/supabase';
import { isSafeNext } from '@/lib/validate';
import { logError } from '@/lib/log';

// GET /auth/callback: exchange the magic-link code for a session, then
// land on next (same-origin only) or /dashboard. A missing or expired
// code goes back to /login with the expired banner.
export async function GET(request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const nextParam = url.searchParams.get('next');
  const next = isSafeNext(nextParam) ? nextParam : '/dashboard';
  const login = new URL('/login', url.origin);
  login.searchParams.set('error', 'expired');
  if (!code) return NextResponse.redirect(login, 307);

  const response = NextResponse.redirect(new URL(next, url.origin), 307);
  const sb = serverClient(request, response);
  if (!sb) return NextResponse.redirect(login, 307);
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) {
    logError('auth.callback_failed', error, {});
    return NextResponse.redirect(login, 307);
  }
  return response;
}
