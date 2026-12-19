"use client";


import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Download, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { AttemptsTable } from "@/components/attempts-table";
import { IntervalBar } from "@/components/interval-bar";
import { Banner, EmptyState, LoadingSkeleton, PageHeader, RunStatusBadge, Shell } from "@/components/shell";
import { api, capture } from "@/lib/api";
import {
  fmtCount,
  fmtDuration,
  fmtTimestamp,
  fmtTokens,
  shortHash,
  shortRunId,
} from "@/lib/format";

// Run detail (DESIGN-COPY 6). Public when the run is public, owner
// otherwise. Polls at 5s while queued or running.
export default function RunDetailPage({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(null);
  const viewedRef = useRef(false);

  const load = useCallback(async () => {
    const res = await api(`/api/runs/${id}`);
    if (!res.ok) {
      setStatus(res.status);
      setError(res.error);
      return null;
    }
    setData(res.data);
    setError(null);
    return res.data;
  }, [id]);

  // Initial fetch: state lands after the await, not synchronously.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const run = data?.run;
  const attempts = data?.attempts || [];
  const active = run && (run.status === "queued" || run.status === "running");

  useEffect(() => {
    if (!run || viewedRef.current) return;
    viewedRef.current = true;
    capture("run_viewed", { run_id: run.id, is_public: run.is_public });
  }, [run]);

  useEffect(() => {
    if (!active) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [active, load]);

  async function act(kind) {
    setBusy(kind);
    if (kind === "retry") {
      const res = await api(`/api/runs/${id}/retry`, { method: "POST", body: "{}" });
      setBusy(null);
      if (!res.ok) return toast.error(res.error);
      toast("Run requeued");
      router.push(`/runs/${res.data.run.id}`);
    } else if (kind === "replay") {
      const res = await api("/api/runs", {
        method: "POST",
        body: JSON.stringify({ split: run.split, playbook_id: run.playbook_id }),
      });
      setBusy(null);
      if (!res.ok) return toast.error(res.error);
      toast("Replay enqueued");
      capture("run_replayed", {
        run_id: run.id,
        revision: run.playbook_version,
        split: run.split,
      });
      router.push(`/runs/${res.data.run.id}`);
    }
  }

  function copyLink() {
    navigator.clipboard?.writeText(window.location.href);
    toast("Link copied");
    capture("run_link_copied", { run_id: id });
  }

  if (!data && !error) {
    return (
      <Shell signedIn>
        <LoadingSkeleton label="Loading this run">
          <Skeleton className="h-16 w-64" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </LoadingSkeleton>
      </Shell>
    );
  }

  if (!data && error) {
    // Signed-out visit to a private run goes to login, not a 404
    // (DESIGN-COPY 1 and 12).
    if (status === 401) {
      return (
        <Shell>
          <EmptyState
            headingLevel={1}
            title="This run is private"
            sentence="Sign in to see it. Public demo runs open without an account."
            action={
              <Button render={<Link href={`/login?next=/runs/${id}`} />}>Sign in</Button>
            }
          />
        </Shell>
      );
    }
    return (
      <Shell signedIn>
        <EmptyState
          headingLevel={1}
          title={status === 404 ? "No run at that id" : "Could not load this run"}
          sentence={error}
          action={
            <div className="flex gap-2">
              <Button type="button" onClick={load}>Try again</Button>
              <Button variant="outline" render={<Link href="/dashboard" />}>
                Go to the dashboard
              </Button>
            </div>
          }
        />
      </Shell>
    );
  }

  const graded = attempts.filter((a) => a.status !== "running").length;
  const total = run.task_count || attempts.length;
  const provenance = data.provenance || {};

  return (
    <Shell signedIn={!run.is_public}>
      <PageHeader
        eyebrow="Run"
        title={shortRunId(run.id)}
        monoTitle
        sentence={`Playbook v${run.playbook_version ?? "unknown"} on the ${run.split} split, task set ${provenance.task_set_version || "unknown"}.`}
        actions={<RunStatusBadge status={run.status} haltReason={run.halt_reason} />}
      />

      {run.status === "failed" && (
        <Banner
          kind="error"
          className="mb-4"
          action={
            <Button type="button" size="sm" disabled={busy === "retry"} onClick={() => act("retry")}>
              {busy === "retry" && <Loader2 className="animate-spin" aria-hidden="true" />}
              Retry run
            </Button>
          }
        >
          This run failed{run.halt_reason ? `: ${run.halt_reason}` : ""}. Attempts
          graded so far stay visible below.
        </Banner>
      )}
      {run.status === "capped" && (
        <Banner kind="warning" className="mb-4">
          {run.halt_reason || "A cap fired"} reached. {graded} of {total} tasks
          graded before the cap; the interval covers graded tasks only.
        </Banner>
      )}
      {active && (
        <Card className="mb-4">
          <CardContent className="flex flex-col gap-3 pt-6">
            <p className="text-sm" role="status">
              {run.status === "queued"
                ? "Queued. The worker claims it next; on the free tier the first wake takes about a minute."
                : `Running, ${graded} of ${total} attempts graded.`}
            </p>
            <Progress
              value={total > 0 ? Math.round((graded / total) * 100) : 0}
              aria-label="Attempts graded"
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
                Pass rate
              </p>
              <div className="mt-2">
                <IntervalBar
                  passed={run.pass_count ?? 0}
                  total={run.task_count ?? 0}
                  low={run.wilson_low}
                  high={run.wilson_high}
                  tone={run.status === "capped" ? "capped" : "pass"}
                />
              </div>
            </div>
            <Metric
              label="Tokens"
              value={fmtTokens(run.tokens_used)}
              caption="of the per-run token cap"
            />
            <Metric
              label="Time"
              value={fmtDuration(run.duration_s)}
              caption="wall clock for this replay"
            />
            <Metric
              label="Attempts"
              value={fmtCount(attempts.length)}
              caption={`across the ${run.split} split`}
            />
          </div>
          <p className="mt-6 text-xs leading-5 text-text-secondary">
            Task set {provenance.task_set_version || "unknown"}{" "}
            <span className="font-mono">{shortHash(provenance.task_set_hash)}</span>,
            playbook <span className="font-mono">{shortHash(provenance.playbook_hash)}</span>,
            model {run.model || "unknown"}
            {run.model_version ? ` ${run.model_version}` : ""}, temperature{" "}
            {run.temperature ?? "unknown"}, seed {run.seed ?? "unknown"}, started{" "}
            {fmtTimestamp(run.started_at || run.created_at)}
            {run.finished_at ? `, finished ${fmtTimestamp(run.finished_at)}` : ""}.
          </p>
        </CardContent>
      </Card>

      <section aria-label="Attempts" className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">Attempts</h2>
        {attempts.length === 0 && !active ? (
          <EmptyState
            title="No attempts graded"
            sentence={
              run.status === "failed"
                ? "The run failed before the first attempt landed. Retry enqueues a fresh run; this row stays as the record."
                : "Nothing has been graded for this run yet."
            }
            action={
              run.status === "failed" || run.status === "capped" ? (
                <Button type="button" disabled={busy === "retry"} onClick={() => act("retry")}>
                  Retry run
                </Button>
              ) : null
            }
          />
        ) : (
          <AttemptsTable
            attempts={attempts}
            caption={`Attempts for run ${shortRunId(run.id)}`}
            expandable
            pageSize={25}
          />
        )}
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={copyLink}>
          <Copy aria-hidden="true" /> Copy link
        </Button>
        <Button
          variant="outline"
          disabled={active}
          render={<a href={`/api/runs/${id}/export?format=json`} download />}
        >
          <Download aria-hidden="true" /> Export JSON
        </Button>
        <Button
          variant="outline"
          disabled={active}
          render={<a href={`/api/runs/${id}/export?format=csv`} download />}
        >
          <Download aria-hidden="true" /> Export CSV
        </Button>
        {!run.is_public && (
          <Button
            type="button"
            disabled={active || busy === "replay"}
            title={active ? "Wait for this run to finish" : undefined}
            onClick={() => act("replay")}
          >
            {busy === "replay" ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw aria-hidden="true" />
            )}
            Replay this revision
          </Button>
        )}
      </div>
    </Shell>
  );
}

function Metric({ label, value, caption }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-text-secondary">{caption}</p>
    </div>
  );
}
