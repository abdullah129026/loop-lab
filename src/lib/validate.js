// Small validators for trust-boundary inputs. No dependency, no magic.

export function isEmail(value) {
  return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function isUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function isIntInRange(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

export function isNonEmptyString(value, maxLen = 500) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLen;
}

export const SPLITS = ['train', 'val', 'test'];

export function isSplit(value) {
  return SPLITS.includes(value);
}

// Playbook versions are short labels like v0 or r3. The route takes the
// label as-is, so anything path-like or long is rejected here.
export function isVersion(value) {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/.test(value);
}

// Same-origin redirect target only. A next param that can leave the site
// turns the login page into an open redirect.
export function isSafeNext(value) {
  return (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\')
  );
}

// JSON body or null. Routes turn null into a 400 that names the fields.
export async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}
