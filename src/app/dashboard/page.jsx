"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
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
import { IntervalBar } from "@/components/interval-bar";
import { RevisionStrip } from "@/components/revision-strip";
import { VerdictBadge } from "@/components/verdict-badge";
import {
  Banner,
  CapsMeters,
  EmptyState,
  LoadingSkeleton,
  PageHeader,
  RunStatusBadge,
  Shell,
} from "@/components/shell";
import { api, capture } from "@/lib/api";
import {
  fmtDuration,
  fmtTimestamp,
  fmtTokens,
  relTime,
  revisionVerdict,
  shortRunId,
} from "@/lib/format";

// Dashboard (DESIGN-COPY 5): strip, chart, runs grouped by revision,
// caps meter. Polls at 5s while a run is running, stops otherwise.
export default function DashboardPage() {
  const router = useRouter();
  const [groups, setGroups] = useState(null);
  const [revisions, setRevisions] = useState([]);
  const [capsData, setCapsData] = useState(null);
  const [error, setError] = useState(null);
  const [pollFails, setPollFails] = useState(0);
  const [filter, setFilter] = useState("all");
  const [expanded, setExpanded] = useState({});
  const [split, setSplit] = useState("val");
  const [enqueuing, setEnqueuing] = useState(false);
  const pollRef = useRef(null);

  const load = useCallback(async (isPoll = false) => {
    const [runsRes, revRes, capsRes] = await Promise.all([
      api("/api/runs"),
      api("/api/revisions"),
      api("/api/caps"),
    ]);
    if (!runsRes.ok) {
      if (isPoll) {
        setPollFails((n) => n + 1);
      } else if (runsRes.status === 503) {
        setGroups([]);
        setError("The database is not connected yet. Runs appear here once Supabase is wired at deploy.");
      } else {
        setGroups([]);
        setError(runsRes.error);
      }
      return;
    }
    setPollFails(0);
    setGroups(runsRes.data.groups || []);
    if (revRes.ok) setRevisions(revRes.data.revisions || []);
    if (capsRes.ok) setCapsData(capsRes.data);
  }, []);

  // Initial fetch: state lands after the await, not synchronously.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const allRuns = useMemo(
    () => (groups || []).flatMap((g) => g.runs.map((r) => ({ ...r, version: g.version }))),
    [groups]
  );
  const running = allRuns.filter((r) => r.status === "running" || r.status === "queued");

  useEffect(() => {
    if (running.length === 0 || pollFails >= 3) return;
    pollRef.current = setInterval(() => load(true), 5000);
    return () => clearInterval(pollRef.current);
  }, [running.length, pollFails, load]);

  async function enqueue(runSplit) {
    setEnqueuing(true);
    const res = await api("/api/runs", {
      method: "POST",
      body: JSON.stringify({ split: runSplit }),
    });
    setEnqueuing(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast("Run enqueued");
    capture("run_created", { split: runSplit, revision: res.data.run.playbook_version });
    await load();
    router.push(`/runs/${res.data.run.id}`);
  }

  // Strip nodes: baseline first, then revisions oldest to newest.
  // Cost renders as tokens on the free route; time against the
  // measured baseline band, never a fixed cap.
  const stripNodes = useMemo(() => {
    const baselineRuns = allRuns.filter((r) => r.version === 0 && r.split === "val" && r.duration_s);
    const band = baselineRuns.length
      ? Math.max(...baselineRuns.map((r) => r.duration_s))
      : null;
    const latestVal = (version) =>
      allRuns.find((r) => r.version === version && r.split === "val" && r.status === "done") ||
      allRuns.find((r) => r.version === version);
    const node = (version, verdict, gain, noise, reason) => {
      const run = latestVal(version);
      return {
        version: `v${version}`,
        verdict,
        gain: gain ?? 0,
        noise: noise ?? "not measured",
        cost: run ? `${fmtTokens(run.tokens_used)} tokens` : "no run yet",
        costCap: capsData ? fmtTokens(capsData.caps.per_run_tokens) : "cap",
        time: run?.duration_s ? fmtDuration(run.duration_s) : "not measured",
        timeCap: band ? fmtDuration(band) : "baseline band",
        reason,
      };
    };
    const nodes = [node(0, "baseline", 0, 0, null)];
    for (const rev of [...revisions].reverse()) {
      if (rev.version == null || rev.version === 0) continue;
      nodes.push(
        node(
          rev.version,
          revisionVerdict(rev.status, rev.gain).strip,
          rev.gain,
          rev.noise_at_decision,
          rev.drop_reason
        )
      );
    }
    return nodes;
  }, [allRuns, revisions, capsData]);

  const chartData = useMemo(() => {
    const versions = [...new Set(allRuns.map((r) => r.version).filter((v) => v != null))]
      .sort((a, b) => a - b);
    return versions.map((version) => {
      const val = allRuns.find(
        (r) => r.version === version && r.split === "val" && r.task_count > 0
      );
      const train = allRuns.find(
        (r) => r.version === version && r.split === "train" && r.task_count > 0
      );
      const pct = (r) => (r ? Math.round((r.pass_rate ?? r.pass_count / r.task_count) * 100) : null);
      return {
        version: `v${version}`,
        val: pct(val),
        train: pct(train),
        band:
          val && val.wilson_low != null
            ? [Math.round(val.wilson_low * 100), Math.round(val.wilson_high * 100)]
            : null,
        valText: val ? `${val.pass_count}/${val.task_count}` : null,
        trainText: train ? `${train.pass_count}/${train.task_count}` : null,
        tokens: val ? val.tokens_used : null,
        duration: val ? val.duration_s : null,
      };
    }).filter((d) => d.val != null || d.train != null);
  }, [allRuns]);

  const filteredGroups = useMemo(() => {
    if (!groups) return [];
    return groups
      .map((g) => ({
        ...g,
        runs: g.runs
          .filter((r) => filter === "all" || r.status === filter)
          .sort((a, b) => (a.status === "running" ? -1 : b.status === "running" ? 1 : 0)),
      }))
      .filter((g) => g.runs.length > 0);
  }, [groups, filter]);
  const shownCount = filteredGroups.reduce(
    (n, g) => n + (expanded[g.version] ? g.runs.length : Math.min(1, g.runs.length)),
    0
  );

  return (
    <Shell signedIn>
      <PageHeader
        eyebrow="Dashboard"
        title="The loop, measured"
        sentence="Every revision, its verdict, and the runs behind it. Gain counts only when it beats the measured noise."
        actions={
          groups && allRuns.length > 0 ? (
            <>
              <Select value={split} onValueChange={setSplit}>
                <SelectTrigger aria-label="Split for the new run" className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="train">train</SelectItem>
                  <SelectItem value="val">val</SelectItem>
                </SelectContent>
              </Select>
              <Button type="button" disabled={enqueuing} onClick={() => enqueue(split)}>
                {enqueuing && <Loader2 className="animate-spin" aria-hidden="true" />}
                New run
              </Button>
            </>
          ) : null
        }
      />

      {running.length > 0 && (
        <p className="mb-4 text-sm text-text-secondary" role="status">
          <Link href={`/runs/${running[0].id}`} className="font-medium text-foreground hover:underline">
            Run {shortRunId(running[0].id)} {running[0].status}
          </Link>
          , {fmtTokens(running[0].tokens_used)} tokens so far
          {capsData ? ` of ${fmtTokens(capsData.caps.per_run_tokens)} cap` : ""}.
        </p>
      )}
      {pollFails >= 2 && (
        <Banner kind="info" className="mb-4">
          Worker unreachable, retrying. Showing the last known data.
        </Banner>
      )}
      {error && (
        <Banner kind="error" className="mb-4">{error}</Banner>
      )}

      {groups === null ? (
        <LoadingSkeleton label="Loading the dashboard">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-48 w-full" />
        </LoadingSkeleton>
      ) : allRuns.length === 0 ? (
        <EmptyState
          headingLevel={2}
          title="No runs yet"
          sentence="Run the baseline first. Three baseline replays measure the noise every later revision has to beat."
          action={
            <Button type="button" disabled={enqueuing} onClick={() => enqueue("val")}>
              {enqueuing && <Loader2 className="animate-spin" aria-hidden="true" />}
              Run the baseline
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-8">
          <section aria-label="Revisions">
            <RevisionStrip
              revisions={stripNodes}
              selected={null}
              onSelect={(v) => router.push(`/playbook/${v.replace("v", "")}`)}
            />
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Pass rate by revision</CardTitle>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  No completed runs yet. The chart plots val and train pass
                  rates with the Wilson band once a run finishes.
                </p>
              ) : (
                <ChartContainer
                  config={{
                    val: { label: "Val", color: "var(--chart-1)" },
                    train: { label: "Train", color: "var(--chart-2)" },
                  }}
                  className="h-64 w-full"
                >
                  <ComposedChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="version" tickLine={false} axisLine={false} interval="preserveStartEnd" />
                    <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                    <ChartTooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <div className="rounded-md border border-border bg-popover p-3 text-xs leading-5 shadow-dialog">
                            <p className="font-mono font-medium">{d.version}</p>
                            {d.valText && <p>Val {d.valText}, band {d.band ? `${d.band[0]}% to ${d.band[1]}%` : "not measured"}</p>}
                            {d.trainText && <p>Train {d.trainText}</p>}
                            {d.tokens != null && <p>{fmtTokens(d.tokens)} tokens, {fmtDuration(d.duration)}</p>}
                          </div>
                        );
                      }}
                    />
                    <Area
                      dataKey="band"
                      stroke="none"
                      fill="var(--chart-1)"
                      fillOpacity={0.15}
                      connectNulls
                    />
                    <Line dataKey="val" stroke="var(--chart-1)" strokeWidth={2} dot connectNulls />
                    <Line dataKey="train" stroke="var(--chart-2)" strokeWidth={2} dot connectNulls />
                  </ComposedChart>
                </ChartContainer>
              )}
              <p className="mt-2 text-xs text-text-secondary">
                Val in green with its Wilson band, train in zinc. Cost lives
                on the strip and the run table, not here.
              </p>
            </CardContent>
          </Card>

          <section aria-label="Runs by revision">
            <div className="mb-3 flex flex-wrap items-center gap-1" role="group" aria-label="Filter runs by status">
              {["all", "running", "done", "failed", "capped"].map((f) => (
                <Button
                  key={f}
                  type="button"
                  size="xs"
                  variant={filter === f ? "secondary" : "ghost"}
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className="capitalize"
                >
                  {f}
                </Button>
              ))}
              {filter !== "all" && (
                <Button type="button" size="xs" variant="link" onClick={() => setFilter("all")}>
                  Clear filters
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-4">
              {filteredGroups.map((group) => {
                const rev = revisions.find((r) => r.version === group.version);
                const verdict = group.version === 0
                  ? { word: "baseline", tone: "neutral" }
                  : revisionVerdict(rev?.status, rev?.gain);
                const visibleRuns = expanded[group.version] ? group.runs : group.runs.slice(0, 1);
                return (
                  <Card key={group.playbook_id}>
                    <CardHeader>
                      <div className="flex flex-wrap items-center gap-3">
                        <CardTitle className="font-mono">v{group.version ?? "unknown"}</CardTitle>
                        <VerdictBadge tone={verdict.tone}>{verdict.word}</VerdictBadge>
                        {rev && rev.gain != null && (
                          <span className="text-sm tabular-nums text-text-secondary">
                            {rev.gain > 0 ? `+${rev.gain}` : rev.gain} tasks on val
                            (noise ±{rev.noise_at_decision ?? "not measured"})
                          </span>
                        )}
                        <span className="text-sm text-text-secondary">
                          {group.runs.length} {group.runs.length === 1 ? "run" : "runs"}
                        </span>
                        {group.runs.length > 1 && (
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            aria-expanded={Boolean(expanded[group.version])}
                            onClick={() =>
                              setExpanded((e) => ({ ...e, [group.version]: !e[group.version] }))
                            }
                          >
                            {expanded[group.version] ? "Show latest only" : "Show all"}
                          </Button>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div
                        tabIndex={0}
                        role="region"
                        aria-label={`Runs for playbook v${group.version}`}
                        className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <Table>
                          <TableCaption className="sr-only">
                            Runs for playbook v{group.version}
                          </TableCaption>
                          <TableHeader>
                            <TableRow>
                              {["Run", "Split", "Status", "Pass rate", "Tokens", "Time", "Started"].map((h) => (
                                <TableHead key={h} className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
                                  {h}
                                </TableHead>
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {visibleRuns.map((run) => (
                              <TableRow key={run.id}>
                                <TableCell className="sticky left-0 z-10 bg-card">
                                  <Link
                                    href={`/runs/${run.id}`}
                                    className="font-mono font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                                  >
                                    {shortRunId(run.id)}
                                  </Link>
                                </TableCell>
                                <TableCell>{run.split}</TableCell>
                                <TableCell>
                                  <RunStatusBadge status={run.status} haltReason={run.halt_reason} />
                                  {run.status === "running" && run.task_count > 0 && (
                                    <Progress
                                      value={Math.round((run.pass_count / run.task_count) * 100)}
                                      className="mt-2 w-32"
                                      aria-label="Run progress"
                                    />
                                  )}
                                  {run.status === "failed" && run.halt_reason && (
                                    <p className="mt-1 max-w-48 truncate text-xs text-fail" title={run.halt_reason}>
                                      {run.halt_reason}
                                    </p>
                                  )}
                                </TableCell>
                                <TableCell className="min-w-[200px]">
                                  <IntervalBar
                                    passed={run.pass_count ?? 0}
                                    total={run.task_count ?? 0}
                                    low={run.wilson_low}
                                    high={run.wilson_high}
                                    tone={run.status === "capped" ? "capped" : "pass"}
                                  />
                                </TableCell>
                                <TableCell className="tabular-nums">{fmtTokens(run.tokens_used)}</TableCell>
                                <TableCell className="tabular-nums">{fmtDuration(run.duration_s)}</TableCell>
                                <TableCell>
                                  <Tooltip>
                                    <TooltipTrigger render={<span className="text-text-secondary" />}>
                                      {relTime(run.started_at || run.created_at)}
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      {fmtTimestamp(run.started_at || run.created_at)}
                                    </TooltipContent>
                                  </Tooltip>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              {filteredGroups.length === 0 && (
                <p className="text-sm text-text-secondary">
                  No {filter} runs. Clear the filter to see every run.
                </p>
              )}
            </div>
            <p className="mt-3 text-xs text-text-secondary">
              Showing {shownCount} of {allRuns.length}
            </p>
          </section>

          {capsData && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <CardTitle>Today&apos;s budget</CardTitle>
                  <Button variant="link" size="sm" render={<Link href="/settings" />}>
                    Change caps
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <CapsMeters capsData={capsData} />
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </Shell>
  );
}
