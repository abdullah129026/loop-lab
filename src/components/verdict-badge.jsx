import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Verdict badges (DESIGN.md 2.1). Color is verdict only: the four
// tints below are the only colored fills in the app. A null result
// gets the neutral tint, never the fail tint.
const tones = {
  pass: "bg-badge-pass-bg text-badge-pass-text border-transparent hover:bg-badge-pass-bg",
  fail: "bg-badge-fail-bg text-badge-fail-text border-transparent hover:bg-badge-fail-bg",
  capped: "bg-badge-capped-bg text-badge-capped-text border-transparent hover:bg-badge-capped-bg",
  neutral:
    "bg-badge-neutral-bg text-badge-neutral-text border-transparent hover:bg-badge-neutral-bg",
};

export function VerdictBadge({ tone = "neutral", className, children, ...props }) {
  return (
    <Badge
      variant="outline"
      className={cn(tones[tone], className)}
      {...props}
    >
      {children}
    </Badge>
  );
}
