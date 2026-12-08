// Wilson score interval for a pass rate. Small sets lie without it, so
// every pass rate in the app goes through here and renders with its
// interval next to it (DESIGN.md 3.1). No bare percentages anywhere.

const Z = 1.96; // 95%

export function wilson(k, n) {
  if (!Number.isFinite(k) || !Number.isFinite(n) || n <= 0) {
    return { lo: 0, hi: 0, rate: 0 };
  }
  const p = Math.min(1, Math.max(0, k / n));
  const d = 1 + (Z * Z) / n;
  const center = p + (Z * Z) / (2 * n);
  const spread = Z * Math.sqrt((p * (1 - p) + (Z * Z) / (4 * n)) / n);
  return {
    lo: Math.max(0, (center - spread) / d),
    hi: Math.min(1, (center + spread) / d),
    rate: p,
  };
}

// "18/25, 52% to 86%" — the one honest way a pass rate is printed.
export function formatInterval(k, n) {
  const { lo, hi } = wilson(k, n);
  return `${k}/${n}, ${Math.round(lo * 100)}% to ${Math.round(hi * 100)}%`;
}
