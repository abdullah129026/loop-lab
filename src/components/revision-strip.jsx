"use client";

import { ArrowDownRight, ArrowUpRight, Check, Minus, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";

// The revision strip (DESIGN.md 3.2): the dashboard's organizing
// element. A horizontal timeline of playbook revisions. Dropped
// revisions stay visible with their reason; hiding them would hide
// the loop's work. Clicking a node opens the revision detail in
// phase-4; here selection is local state for the gallery demo.
//
// Revision shape: { version, verdict, gain, noise, cost, costCap, time, timeCap, reason }
// verdict: "baseline" | "kept" | "dropped" | "capped" | "null"
// gain/noise: paired val gain in tasks and the measured noise band.
// cost/time render against their caps: "$0.42 of $0.50 · 3m 32s of 5m".
const verdictMark = {
  baseline: { icon: null, word: "baseline", className: "text-text-secondary" },
  kept: { icon: Check, word: "kept", className: "text-pass" },
  dropped: { icon: X, word: "dropped", className: "text-fail" },
  capped: { icon: TriangleAlert, word: "capped", className: "text-capped" },
  null: { icon: Minus, word: "null result", className: "text-text-secondary" },
};

export function RevisionStrip({
  revisions,
  selected,
  onSelect,
  className,
}) {
  return (
    <ol
      className={cn("flex items-stretch gap-0 overflow-x-auto", className)}
      // Right-edge fade: the strip scrolls, and a node cut mid-way is
      // the cue, but the fade makes it unmistakable at small widths.
      style={{ maskImage: "linear-gradient(to right, black calc(100% - 24px), transparent)" }}
    >
      {revisions.map((rev, i) => {
        // Unknown verdicts fall back to null, never a crash in phase-4.
        const mark = verdictMark[rev.verdict] ?? verdictMark.null;
        const Icon = mark.icon;
        const isSelected = selected === rev.version;
        const gain = rev.gain ?? 0;
        return (
          // min-w-56: the gain and cost lines fit on one line each
          // (whitespace-nowrap below); the strip scrolls instead of
          // squeezing them, and the edge fade says so.
          <li key={rev.version} className="flex min-w-56 flex-1 items-stretch">
            <button
              type="button"
              onClick={() => onSelect?.(rev.version)}
              aria-pressed={isSelected}
              className={cn(
                "flex w-full flex-col gap-1 rounded-lg border border-border bg-card p-3 text-left transition-colors",
                "hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                isSelected && "border-border-strong bg-surface-raised"
              )}
            >
              <span className="flex items-center gap-1.5">
                <span className="font-mono text-xs text-text-secondary">
                  {rev.version}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 text-xs font-medium",
                    mark.className
                  )}
                >
                  {Icon && <Icon className="size-3.5" aria-hidden="true" />}
                  {mark.word}
                </span>
              </span>
              {rev.verdict !== "baseline" && (
                <span className="flex items-center gap-1 whitespace-nowrap text-sm font-medium tabular-nums">
                  {gain > 0 && (
                    <>
                      <ArrowUpRight className="size-4 text-pass" aria-hidden="true" />
                      <span className="text-pass">+{gain} tasks</span>
                    </>
                  )}
                  {gain < 0 && (
                    <>
                      <ArrowDownRight className="size-4 text-fail" aria-hidden="true" />
                      <span className="text-fail">{gain} tasks</span>
                    </>
                  )}
                  {gain === 0 && (
                    <span className="text-text-secondary">±0 tasks</span>
                  )}
                  <span className="font-normal text-text-secondary">
                    (noise ±{rev.noise})
                  </span>
                </span>
              )}
              <span className="whitespace-nowrap text-xs tabular-nums text-text-secondary">
                {rev.cost} of {rev.costCap} · {rev.time} of {rev.timeCap}
              </span>
              {rev.verdict === "dropped" && rev.reason && (
                <span className="text-xs text-fail">{rev.reason}</span>
              )}
            </button>
            {i < revisions.length - 1 && (
              <span
                aria-hidden="true"
                className="mx-1 h-px w-4 shrink-0 self-center bg-border"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
