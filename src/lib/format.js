// Display formatting shared by every screen. Numbers stay tabular in
// the UI; these helpers only shape the text.

export function fmtDuration(seconds) {
  if (!Number.isFinite(seconds)) return "not measured";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

export function fmtTokens(tokens) {
  if (!Number.isFinite(tokens)) return "0";
  if (Math.abs(tokens) >= 1000) {
    const k = tokens / 1000;
    return `${k >= 100 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(tokens);
}

export function fmtCount(n) {
  return Number.isFinite(n) ? n.toLocaleString("en-US") : "0";
}

export function fmtUsd(usd) {
  return `$${(Number.isFinite(usd) ? usd : 0).toFixed(2)}`;
}

// Run ids are uuids; the short form is what headers and tables show.
export function shortRunId(id) {
  return id ? `r-${String(id).slice(0, 6)}` : "r-unknown";
}

export function shortHash(hash) {
  return hash ? String(hash).slice(0, 10) : "unknown";
}

export function relTime(iso, now = new Date()) {
  if (!iso) return "not started";
  const diff = Math.floor((now - new Date(iso)) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function fmtTimestamp(iso) {
  if (!iso) return "not recorded";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Verdict word and tone for a revision status, one place so the strip,
// cards, and badges never disagree. Pending is the pre-verdict state.
export function revisionVerdict(status, gain) {
  if (status === "kept") return { word: "kept", tone: "pass", strip: "kept" };
  if (status === "dropped") return { word: "dropped", tone: "fail", strip: "dropped" };
  if (status === "pending") return { word: "running", tone: "neutral", strip: "null" };
  if (gain === 0) return { word: "null result", tone: "neutral", strip: "null" };
  return { word: status || "null result", tone: "neutral", strip: "null" };
}

export function runStatusTone(status) {
  if (status === "done") return "pass";
  if (status === "failed") return "fail";
  if (status === "capped") return "capped";
  return "neutral";
}

export function attemptTone(status) {
  if (status === "pass") return "pass";
  if (status === "fail" || status === "error") return "fail";
  return "neutral";
}
