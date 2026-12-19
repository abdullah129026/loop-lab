"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, Info, TriangleAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { TableHead } from "@/components/ui/table";
import { VerdictBadge } from "@/components/verdict-badge";
import { fmtCount, runStatusTone } from "@/lib/format";
import { cn } from "@/lib/utils";

// Shared shells and patterns (DESIGN-COPY 2 and 3). One top bar, one
// footer, one banner shape, one empty state, so screens cannot drift.

export function TopBar({ signedIn = false, minimal = false }) {
  const pathname = usePathname();
  const links = minimal
    ? []
    : signedIn
      ? [
          { href: "/dashboard", label: "Dashboard" },
          { href: "/playbook", label: "Playbook" },
          { href: "/settings", label: "Settings" },
          { href: "/docs", label: "Method" },
        ]
      : [
          { href: "/docs", label: "Method" },
          { href: "/#demo", label: "Demo run" },
          { href: "/login", label: "Sign in" },
        ];
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 w-full max-w-[1120px] items-center justify-between px-5 sm:px-6">
        <Link
          href="/"
          className="rounded-md px-1 py-2 text-base font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          Loop Lab
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          {links.map((link) => {
            const current = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-2 text-sm text-text-secondary transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  current && "text-foreground underline decoration-2 underline-offset-8"
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-3 px-5 py-6 sm:px-6">
        <p className="text-sm text-text-secondary">
          Train/val/test split, paired replay, Wilson intervals, leak check.
        </p>
        <nav aria-label="Footer" className="flex items-center gap-2 text-sm text-text-secondary">
          <Link className="rounded-md px-2 py-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/docs">Docs</Link>
          <Link className="rounded-md px-2 py-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/terms">Terms</Link>
          <Link className="rounded-md px-2 py-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" href="/privacy">Privacy</Link>
          <a
            className="rounded-md px-2 py-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href="https://github.com/abdullah129026/loop-lab"
            target="_blank"
            rel="noreferrer"
          >
            Repo
          </a>
        </nav>
      </div>
    </footer>
  );
}

export function Shell({ signedIn = false, minimal = false, children }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <TopBar signedIn={signedIn} minimal={minimal} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1120px] flex-1 px-5 py-8 outline-none sm:px-6 sm:py-10">
        {children}
      </main>
      <Footer />
    </>
  );
}

export function PageHeader({ eyebrow, title, sentence, actions, monoTitle = false }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
          {eyebrow}
        </p>
        <h1
          className={cn(
            "mt-1 text-[28px] font-semibold leading-9 tracking-tight",
            monoTitle && "font-mono"
          )}
        >
          {title}
        </h1>
        {sentence && <p className="mt-1 max-w-2xl text-[15px] leading-6 text-text-secondary">{sentence}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const bannerStyles = {
  info: "border-border bg-card text-foreground",
  warning: "border-transparent bg-badge-capped-bg text-badge-capped-text",
  error: "border-transparent bg-badge-fail-bg text-badge-fail-text",
};
const bannerIcons = { info: Info, warning: TriangleAlert, error: XCircle };

export function Banner({ kind = "info", children, action, className }) {
  const Icon = bannerIcons[kind] || Info;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-[10px] border p-3 text-sm leading-6",
        bannerStyles[kind],
        className
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">{children}</p>
      {action}
    </div>
  );
}

// headingLevel follows where the state sits: 1 when it is the whole
// page, 2 under a page header, 3 (default) inside a section.
export function EmptyState({ title, sentence, action, headingLevel = 3 }) {
  const Heading = `h${headingLevel}`;
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 px-6 py-12 text-center">
        <Heading className="text-lg font-semibold">{title}</Heading>
        <p className="max-w-md text-sm leading-6 text-text-secondary">{sentence}</p>
        {action && <div className="mt-3">{action}</div>}
      </CardContent>
    </Card>
  );
}

// Skeletons are decoration; the status line is what a screen reader
// gets while a view loads, instead of silence.
export function LoadingSkeleton({ label = "Loading", children }) {
  return (
    <>
      <p role="status" className="sr-only">{label}</p>
      <div className="flex flex-col gap-4" aria-hidden="true">
        {children}
      </div>
    </>
  );
}

export function RunningDot() {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-2 animate-pulse rounded-full bg-pass motion-reduce:animate-none"
    />
  );
}

export function RunStatusBadge({ status, haltReason }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <VerdictBadge tone={runStatusTone(status)}>
        {status === "running" && <RunningDot />}
        {status}
      </VerdictBadge>
      {status === "capped" && haltReason && (
        <span className="text-xs text-text-secondary">{haltReason}</span>
      )}
    </span>
  );
}

// Density switch (DESIGN-COPY 3.1): three small buttons, aria-pressed.
export function DensitySwitch({ density, setDensity, densities }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Table density">
      {densities.map((d) => (
        <Button
          key={d}
          type="button"
          size="xs"
          variant={density === d ? "secondary" : "ghost"}
          aria-pressed={density === d}
          onClick={() => setDensity(d)}
          className="capitalize"
        >
          {d}
        </Button>
      ))}
    </div>
  );
}

// Sortable header: button inside th, aria-sort on the th only, first
// click ascending (DESIGN-COPY 3.1, gallery fix included here).
export function SortHead({ label, sortKey, sort, onSort, className }) {
  const active = sort.key === sortKey;
  const Icon = active ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TableHead
      aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
      className={className}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="inline-flex items-center gap-1 py-1.5 text-xs font-medium uppercase tracking-[0.08em] text-text-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </TableHead>
  );
}

export function useSort(initialKey) {
  const [sort, setSort] = useState({ key: initialKey, dir: "asc" });
  function onSort(key) {
    setSort((s) =>
      s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }
    );
  }
  return { sort, onSort };
}


export function sortRows(rows, sort, getters) {
  const get = getters[sort.key];
  if (!get) return rows;
  const dir = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = get(a);
    const vb = get(b);
    if (typeof va === "string" || typeof vb === "string") {
      return String(va ?? "").localeCompare(String(vb ?? "")) * dir;
    }
    return ((va ?? 0) - (vb ?? 0)) * dir;
  });
}

export function Pagination({ page, pages, onPage, total, shown }) {
  if (pages <= 1) {
    return (
      <p className="mt-3 text-xs text-text-secondary">
        Showing {shown} of {total}
      </p>
    );
  }
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-text-secondary">
        Showing {shown} of {total}
      </p>
      <div className="flex items-center gap-1">
        <Button type="button" size="xs" variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Prev
        </Button>
        {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
          <Button
            key={p}
            type="button"
            size="xs"
            variant={p === page ? "secondary" : "ghost"}
            aria-current={p === page ? "page" : undefined}
            onClick={() => onPage(p)}
          >
            {p}
          </Button>
        ))}
        <Button type="button" size="xs" variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

// One usage meter: label, used of allowed, progress bar. Zero usage
// reads as words, not a zero bar (DESIGN-COPY 8.2).
export function Meter({ label, used, allowed, format = fmtCount, emptyText }) {
  const pct = allowed > 0 ? Math.min(100, Math.round((used / allowed) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-sm tabular-nums text-text-secondary">
          {used === 0 && emptyText
            ? emptyText
            : `${format(used)} of ${format(allowed)}`}
        </p>
      </div>
      <Progress value={pct} className="mt-2" aria-label={`${label}: ${format(used)} of ${format(allowed)}`} />
    </div>
  );
}

// Today's budget meters, shared by dashboard and settings. Token caps
// replaced dollar caps on the free route (Dec 14), so the meters are
// tokens, iterations, and runs.
export function CapsMeters({ capsData }) {
  if (!capsData) return null;
  const { caps, usage } = capsData;
  const tokenPct = caps.per_day_tokens > 0 ? usage.tokens_today / caps.per_day_tokens : 0;
  return (
    <div className="flex flex-col gap-5">
      <Meter
        label="Tokens today"
        used={usage.tokens_today}
        allowed={caps.per_day_tokens}
        emptyText="No spend today yet"
      />
      <Meter
        label="Iterations today"
        used={usage.iterations_today}
        allowed={caps.iterations_per_day}
        emptyText="No iterations today yet"
      />
      <Meter
        label="Runs today"
        used={usage.runs_today}
        allowed={caps.daily_run_quota}
        emptyText="No runs today yet"
      />
      {tokenPct >= 0.8 && (
        <Banner kind="warning">
          Daily token spend is at {Math.round(tokenPct * 100)}%. The next run may cap.
        </Banner>
      )}
    </div>
  );
}
