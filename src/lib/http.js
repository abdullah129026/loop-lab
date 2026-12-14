// One error shape for every API route: {error: {code, message}}.
// Messages name the cause and the next action, never just "failed".
// Plain Response.json (not NextResponse) so this module also imports under
// plain node for unit tests. Routes that set cookies build a NextResponse
// themselves; this helper never sets one.
export function json(data, status = 200, headers) {
  return Response.json(data, { status, headers });
}

export function err(code, message, status = 400) {
  return Response.json({ error: { code, message } }, { status });
}

export function badRequest(message) {
  return err('bad_request', message, 400);
}

export function unauthorized(message = 'Sign in first.') {
  return err('unauthorized', message, 401);
}

export function forbidden(message = 'That does not belong to your account.') {
  return err('forbidden', message, 403);
}

export function notFound(message = 'Nothing at that id. Check the URL.') {
  return err('not_found', message, 404);
}

export function conflict(message) {
  return err('conflict', message, 409);
}

export function tooMany(message) {
  return err('quota_exceeded', message, 429);
}

// Fail closed when Supabase env is missing. A 503 says "not connected yet";
// a 500 would read as a crash and hide the real cause.
export function unconfigured(message = 'The database is not connected yet.') {
  return err('unconfigured', message, 503);
}

export function internal(message = 'Something went wrong on our side. Try again in a few minutes.') {
  return err('internal', message, 500);
}
