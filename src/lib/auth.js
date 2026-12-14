import { serverClient } from './supabase.js';

// Returns the signed-in user ({id, email}) or null. Never throws on a
// missing or expired session; routes turn null into 401.
export async function sessionUser(request) {
  const sb = serverClient(request);
  if (!sb) return null;
  try {
    const { data, error } = await sb.auth.getUser();
    if (error || !data || !data.user) return null;
    return { id: data.user.id, email: data.user.email || null };
  } catch {
    return null;
  }
}

export async function sessionUserId(request) {
  const user = await sessionUser(request);
  return user ? user.id : null;
}
