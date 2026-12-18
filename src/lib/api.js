"use client";

// Thin fetch wrapper for the phase-3 API. Every route answers with the
// data shape or {error: {code, message}}; this turns both into one
// result so pages render the message instead of guessing.
export async function api(path, options = {}) {
  let res;
  try {
    res = await fetch(path, {
      headers: { "content-type": "application/json" },
      ...options,
    });
  } catch {
    return { ok: false, status: 0, error: "Network error. Check your connection and try again." };
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: body?.error?.code || null,
      error: body?.error?.message || "Something went wrong. Try again.",
    };
  }
  return { ok: true, status: res.status, data: body };
}

// Analytics shim (DESIGN-COPY 14). No PostHog key in v1, so this is a
// no-op unless a posthog global exists. Aggregates only, never
// transcript content.
export function capture(event, properties = {}) {
  try {
    if (typeof window !== "undefined" && window.posthog?.capture) {
      window.posthog.capture(event, properties);
    }
  } catch {
    // analytics never breaks a page
  }
}
