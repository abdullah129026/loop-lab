"use client";

import { wilson } from "@/lib/wilson";
import { cn } from "@/lib/utils";

// The interval bar (DESIGN.md 3.1): every pass rate renders as a dot
// at the measured rate, a whisker spanning the Wilson 95% interval,
// and the interval written as text next to it. A bare percentage
// never appears.
//
// Props: passed, total, tone ("pass" | "fail" | "capped" | "neutral"),
// low, high. total 0 means no tasks were graded: the track renders
// with no dot and the text says so. passed 0 with total > 0 is a null
// result, a first-class state with its interval shown, never styled
// as an error. When low/high arrive from the server they win: the
// server is the source of truth for the interval (DESIGN-COPY 16).
const toneDot = {
  pass: "bg-pass",
  fail: "bg-fail",
  capped: "bg-capped",
  neutral: "bg-interval",
};

export function IntervalBar({ passed, total, tone = "pass", low, high, className }) {
  const computed = wilson(passed, total);
  const lo = Number.isFinite(low) ? low : computed.lo;
  const hi = Number.isFinite(high) ? high : computed.hi;
  const rate = computed.rate;
  const graded = total > 0;
  return (
    <div className={cn("w-full", className)}>
      <div className="relative h-2 w-full rounded-full bg-surface-raised">
        {/* faint gridlines at 25, 50, 75 */}
        {[25, 50, 75].map((p) => (
          <span
            key={p}
            aria-hidden="true"
            className="absolute top-0 h-full w-px bg-border-strong"
            style={{ left: `${p}%` }}
          />
        ))}
        {graded && (
          <>
            <span
              aria-hidden="true"
              className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-interval"
              style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }}
            />
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full",
                toneDot[tone]
              )}
              // Clamped 4px in from each end so a 0% or 100% rate does
              // not render half a dot outside the track.
              style={{ left: `clamp(4px, ${rate * 100}%, calc(100% - 4px))` }}
            />
          </>
        )}
      </div>
      <p className="mt-1.5 text-sm tabular-nums text-text-secondary">
        {graded
          ? `${passed}/${total}, ${Math.round(lo * 100)}% to ${Math.round(hi * 100)}%`
          : "no tasks graded yet"}
      </p>
    </div>
  );
}
