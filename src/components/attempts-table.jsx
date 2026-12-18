"use client";

import { Fragment, useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { VerdictBadge } from "@/components/verdict-badge";
import { DensitySwitch, Pagination, RunningDot, SortHead, sortRows, useSort } from "@/components/shell";
import { useDensity } from "@/hooks/use-density";
import { attemptTone, fmtCount, fmtDuration, shortHash } from "@/lib/format";
import { cn } from "@/lib/utils";

// Attempts table, shared by run detail and the landing demo run
// (DESIGN-COPY 4.4, 6.3). One implementation: if the two drift, the
// landing is wrong by definition.
export function AttemptsTable({
  attempts,
  caption,
  showSplit = false,
  expandable = false,
  pageSize = 15,
}) {
  const { density, setDensity, rowClass, densities } = useDensity();
  const { sort, onSort } = useSort("task");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);

  const sorted = useMemo(
    () =>
      sortRows(attempts, sort, {
        task: (a) => a.task_title || "",
        verdict: (a) => a.status,
        tokens: (a) => a.tokens_used,
        time: (a) => a.duration_s,
      }),
    [attempts, sort]
  );
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages);
  const visible = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);
  const colCount = showSplit ? 7 : 6;

  return (
    <div>
      <div className="mb-2 flex items-center justify-end">
        <DensitySwitch density={density} setDensity={setDensity} densities={densities} />
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label={caption}
        className="overflow-x-auto rounded-[10px] border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Table>
          <TableCaption className="sr-only">{caption}</TableCaption>
          <TableHeader>
            <TableRow>
              <SortHead
                label="Task"
                sortKey="task"
                sort={sort}
                onSort={(k) => { onSort(k); setPage(1); }}
                className="sticky left-0 z-10 min-w-[200px] bg-card"
              />
              {showSplit && (
                <TableHead className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
                  Split
                </TableHead>
              )}
              <SortHead label="Verdict" sortKey="verdict" sort={sort} onSort={(k) => { onSort(k); setPage(1); }} className="min-w-24" />
              <TableHead className="min-w-[180px] text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
                Failing tests
              </TableHead>
              <TableHead className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
                Steps
              </TableHead>
              <SortHead label="Tokens" sortKey="tokens" sort={sort} onSort={(k) => { onSort(k); setPage(1); }} className="min-w-24" />
              <SortHead label="Time" sortKey="time" sort={sort} onSort={(k) => { onSort(k); setPage(1); }} className="min-w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((a) => {
              const open = expandable && openId === a.id;
              const failing = Array.isArray(a.failing_tests) ? a.failing_tests : [];
              return (
                <Fragment key={a.id}>
                  <TableRow className={rowClass}>
                    <TableCell className="sticky left-0 z-10 max-w-[260px] bg-card">
                      {expandable ? (
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => setOpenId(open ? null : a.id)}
                          className="flex max-w-full items-center gap-1.5 text-left font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          {open ? (
                            <ChevronDown className="size-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate">{a.task_title || "Untitled task"}</span>
                        </button>
                      ) : (
                        <span className="block truncate font-medium">{a.task_title || "Untitled task"}</span>
                      )}
                    </TableCell>
                    {showSplit && <TableCell className="text-text-secondary">{a.split}</TableCell>}
                    <TableCell>
                      <VerdictBadge tone={attemptTone(a.status)}>
                        {a.status === "running" && <RunningDot />}
                        {a.status}
                      </VerdictBadge>
                    </TableCell>
                    <TableCell className="max-w-[240px]">
                      {failing.length > 0 ? (
                        <Tooltip>
                          <TooltipTrigger
                            render={
                              <span className="block truncate font-mono text-xs text-text-secondary" />
                            }
                          >
                            {failing.join(", ")}
                          </TooltipTrigger>
                          <TooltipContent>{failing.join(", ")}</TooltipContent>
                        </Tooltip>
                      ) : (
                        <span className="text-text-secondary">none</span>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">{a.steps ?? "not recorded"}</TableCell>
                    <TableCell className="tabular-nums">{fmtCount(a.tokens_used)}</TableCell>
                    <TableCell className="tabular-nums">{fmtDuration(a.duration_s)}</TableCell>
                  </TableRow>
                  {open && (
                    <TableRow>
                      <TableCell colSpan={colCount} className="bg-surface">
                        <AttemptDetail attempt={a} />
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
            {visible.length === 0 && (
              <TableRow>
                <TableCell colSpan={colCount} className="py-8 text-center text-text-secondary">
                  No attempts graded yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <p role="status" className="sr-only">
        Sorted by {sort.key}, {sort.dir === "asc" ? "ascending" : "descending"}, {sorted.length} rows
      </p>
      <Pagination
        page={safePage}
        pages={pages}
        onPage={setPage}
        total={sorted.length}
        shown={visible.length}
      />
    </div>
  );
}

function AttemptDetail({ attempt: a }) {
  const failing = Array.isArray(a.failing_tests) ? a.failing_tests : [];
  return (
    <div className="flex flex-col gap-3 px-2 py-3 text-sm leading-6">
      <p className="font-medium">{a.task_title || "Untitled task"}</p>
      {a.grade_reason && <p>{a.grade_reason}</p>}
      {failing.length > 0 && (
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
            Failing tests
          </p>
          <ul className="mt-1 font-mono text-xs">
            {failing.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      {a.failure_excerpt && (
        <pre className="overflow-x-auto rounded-md border border-border bg-card p-3 font-mono text-xs leading-5">
          {a.failure_excerpt}
        </pre>
      )}
      {a.first_wrong_step != null && (
        <p className="text-text-secondary">First wrong step: {a.first_wrong_step}</p>
      )}
      <p className="text-xs tabular-nums text-text-secondary">
        {a.steps ?? "not recorded"} steps, {fmtCount(a.tokens_used)} tokens,{" "}
        {fmtDuration(a.duration_s)}
      </p>
      {a.transcript_ref && (
        <p className="text-xs text-text-secondary">
          Transcript <span className="font-mono">{shortHash(a.transcript_ref)}</span>. Full
          transcript stored, secrets redacted at write time.
        </p>
      )}
    </div>
  );
}

export function AttemptsSkeleton() {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-2")}>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-md bg-surface-raised motion-reduce:animate-none" />
      ))}
    </div>
  );
}
