"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BackgroundBeams } from "@/components/ui/background-beams";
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
import { AttemptsTable } from "@/components/attempts-table";
import { IntervalBar } from "@/components/interval-bar";
import { Banner, RunStatusBadge, Shell } from "@/components/shell";
import { api, capture } from "@/lib/api";
import { fmtCount, fmtDuration, fmtTokens, shortHash, shortRunId } from "@/lib/format";

// Landing (DESIGN-COPY 4). Everything below the hero is numbers from
// /api/demo. Before a demo run exists the page says so, plainly, in
// the same layout the real numbers will take. Never fake numbers.
export default function Home() {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    let live = true;
    api("/api/demo").then((res) => {
      if (!live) return;
      if (res.ok) setState({ loading: false, data: res.data, error: null });
      else if (res.status === 503)
        setState({ loading: false, data: { run: null, runs: [], revisions: [] }, error: null });
      else setState({ loading: false, data: null, error: res.error });
    });
    return () => { live = false; };
  }, []);

  const runs = state.data?.runs || [];
  const revisions = state.data?.revisions || [];
  const kept = revisions.filter((r) => r.status === "kept");
  const dropped = revisions.filter((r) => r.status === "dropped");
  const latestKept = kept[0] || null;
  const hasDemo = runs.length > 0;
  const demoAttempts = runs.flatMap(({ run, attempts }) =>
    (attempts || []).map((a) => ({ ...a, split: run.split }))
  );

  function copyDemoLink() {
    const run = state.data?.run;
    if (!run) return;
    navigator.clipboard?.writeText(`${window.location.origin}/runs/${run.id}`);
    toast("Link copied");
    capture("run_link_copied", { run_id: run.id });
  }

  return (
    <Shell>
      <section className="relative overflow-hidden rounded-[10px] border border-border px-5 py-12 sm:px-10">
        <BackgroundBeams className="absolute inset-0" />
        <div className="relative">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
            Loop Lab
          </p>
          <p className="mt-2 max-w-2xl text-[15px] leading-6 text-text-secondary">
            Run an agent, grade it, rewrite its playbook from the failures, and
            prove the next run is better.
          </p>
          <h1 className="mt-6 max-w-3xl text-[32px] font-semibold leading-tight tracking-tight sm:text-[40px]">
            {state.loading ? (
              "The loop has not completed a run yet"
            ) : latestKept ? (
              <>The loop <span className="text-pass">beat noise</span></>
            ) : hasDemo ? (
              "No improvement found"
            ) : (
              "The loop has not completed a run yet"
            )}
          </h1>
          <p className="mt-3 max-w-2xl text-[15px] leading-6 text-text-secondary">
            {latestKept
              ? `Playbook v${latestKept.version} gained ${latestKept.gain} tasks on val (noise plus or minus ${latestKept.noise_at_decision ?? "not measured"}).`
              : "Three baselines, two iterations, one held-out run. Every number below comes from a real run, with its interval next to it."}
          </p>

          <div className="mt-8">
            {state.loading ? (
              <Skeleton className="h-40 w-full" />
            ) : state.error ? (
              <Banner kind="error">{state.error}</Banner>
            ) : hasDemo ? (
              <HeadlineTable
                runs={runs}
                onCompare={() => {
                  setCompareOpen(true);
                  capture("heldout_compared", { run_id: state.data.run.id });
                }}
              />
            ) : (
              <Card>
                <CardContent className="py-8 text-center">
                  <p className="font-medium">The demo run has not completed yet</p>
                  <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-text-secondary">
                    When it does, this table shows train, val, and test pass
                    rates for one playbook revision, each with its Wilson
                    interval. Until then there is nothing honest to print.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>

          <Button
            className="mt-8"
            render={<a href="#demo" />}
          >
            View the demo run
          </Button>
        </div>
      </section>

      <section aria-labelledby="how" className="mt-12">
        <h2 id="how" className="text-xl font-semibold">How the loop works</h2>
        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ["Run", "The agent attempts each task with the current playbook."],
            ["Grade", "Hidden tests grade every attempt. Pass or fail, no partial credit."],
            ["Reflect", "Failures cluster into lessons. The reflector sees train and val only."],
            ["Curate", "One delta joins the playbook. Nothing else changes."],
            ["Replay", "The same tasks run again. Gain must beat the measured noise."],
          ].map(([title, sentence], i) => (
            <li key={title}>
              <Card className="h-full">
                <CardHeader>
                  <p className="text-xs tabular-nums text-text-secondary">{i + 1}</p>
                  <CardTitle>{title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-6 text-text-secondary">{sentence}</p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="method" className="mt-12">
        <h2 id="method" className="text-xl font-semibold">The method</h2>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          {[
            ["Split", "60 tasks, 25 train, 25 val, 10 test. The test set runs once, at the end, on the final promoted revision."],
            ["Noise", "The baseline runs three times first. A revision is kept only if its paired gain on val beats the measured spread or one task, whichever is larger."],
            ["Promotion", "Pass rate, time, and cost count equally. A revision that gains on val but costs more than its band is dropped."],
            ["Leak check", "Test files carry canary strings. After every revision, the playbook and prompts are grepped for them. A hit blocks the revision."],
          ].map(([title, text]) => (
            <div key={title}>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-6 text-text-secondary">{text}</p>
            </div>
          ))}
        </div>
        <Button variant="link" className="mt-4 px-0" render={<Link href="/docs" />}>
          Full method
        </Button>
      </section>

      <section id="demo" aria-labelledby="demo-heading" className="mt-12 scroll-mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="demo-heading" className="text-xl font-semibold">A real run</h2>
          {hasDemo && (
            <Button type="button" variant="outline" onClick={copyDemoLink}>
              <Copy aria-hidden="true" /> Copy link
            </Button>
          )}
        </div>
        {state.loading ? (
          <Skeleton className="mt-4 h-64 w-full" />
        ) : hasDemo ? (
          <div className="mt-4 flex flex-col gap-4">
            {runs.map(({ run, provenance }) => (
              <Card key={run.id}>
                <CardContent className="flex flex-col gap-4 pt-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href={`/runs/${run.id}`}
                      className="font-mono font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {shortRunId(run.id)}
                    </Link>
                    <span className="text-sm text-text-secondary">
                      playbook v{run.playbook_version ?? "unknown"}, {run.split} split
                    </span>
                    <RunStatusBadge status={run.status} haltReason={run.halt_reason} />
                    <span className="text-sm tabular-nums text-text-secondary">
                      {fmtTokens(run.tokens_used)} tokens, {fmtDuration(run.duration_s)}
                    </span>
                  </div>
                  {run.status === "capped" && (
                    <Banner kind="warning">
                      This run capped: {run.halt_reason || "a cap fired"}. Attempts graded
                      before the cap stay visible below.
                    </Banner>
                  )}
                  {run.status === "failed" && (
                    <Banner kind="error">
                      This run failed{run.halt_reason ? `: ${run.halt_reason}` : ""}. Attempts
                      graded so far stay visible below.
                    </Banner>
                  )}
                  <div className="max-w-md">
                    <IntervalBar
                      passed={run.pass_count ?? 0}
                      total={run.task_count ?? 0}
                      low={run.wilson_low}
                      high={run.wilson_high}
                      tone={run.status === "capped" ? "capped" : "pass"}
                    />
                  </div>
                  <p className="text-xs leading-5 text-text-secondary">
                    Task set {provenance?.task_set_version || "unknown"}{" "}
                    <span className="font-mono">{shortHash(provenance?.task_set_hash)}</span>,
                    playbook <span className="font-mono">{shortHash(provenance?.playbook_hash)}</span>,
                    model {run.model || "unknown"}
                    {run.model_version ? ` ${run.model_version}` : ""}, temperature{" "}
                    {run.temperature ?? "unknown"}, seed {run.seed ?? "unknown"}.
                  </p>
                </CardContent>
              </Card>
            ))}
            <AttemptsTable
              attempts={demoAttempts}
              caption="Demo run attempts by task"
              showSplit
              pageSize={15}
            />
            <Banner kind="info">
              The task set is a public benchmark subset. The model may have seen
              these tasks, so these numbers demo the loop machinery, not a claim
              about general ability.
            </Banner>
          </div>
        ) : (
          <p className="mt-4 text-sm leading-6 text-text-secondary">
            No public demo run exists yet. The first completed run will be
            embedded here in full, attempts and all, so the headline number
            can be checked from the table alone.
          </p>
        )}
      </section>

      <section aria-labelledby="failures" className="mt-12">
        <h2 id="failures" className="text-xl font-semibold">Where the loop did not help</h2>
        {dropped.length === 0 ? (
          <p className="mt-3 text-sm leading-6 text-text-secondary">
            Nothing dropped yet. The first dropped revision will be listed here
            with its reason.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {dropped.map((r) => (
              <li key={r.version} className="rounded-[10px] border border-border bg-card p-3 text-sm leading-6">
                <span className="font-mono">v{r.version}</span> dropped
                {r.drop_reason ? `: ${r.drop_reason}` : "."}{" "}
                <span className="tabular-nums text-text-secondary">
                  Gain {r.gain ?? "not measured"} tasks, noise plus or minus{" "}
                  {r.noise_at_decision ?? "not measured"}.
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12 flex flex-col items-center gap-4 py-6 text-center">
        <p className="text-lg font-medium">The numbers above are the whole pitch.</p>
        <Button render={<a href="#demo" />}>View the demo run</Button>
      </section>

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Held-out, next to train and val</DialogTitle>
            <DialogDescription>
              The test split runs once, on the final promoted revision. With
              10 tasks it is directional, never the lead number.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-5">
            {runs.map(({ run }) => (
              <div key={run.id}>
                <p className="mb-1 text-sm font-medium capitalize">
                  {run.split}
                  {run.split === "test" && (
                    <span className="ml-2 font-normal text-text-secondary">directional, n=10</span>
                  )}
                </p>
                <IntervalBar
                  passed={run.pass_count ?? 0}
                  total={run.task_count ?? 0}
                  low={run.wilson_low}
                  high={run.wilson_high}
                />
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

function HeadlineTable({ runs, onCompare }) {
  const bySplit = Object.fromEntries(runs.map(({ run }) => [run.split, run]));
  return (
    <Card>
      <CardContent className="pt-2">
        <div
          tabIndex={0}
          role="region"
          aria-label="Demo revision pass rates by split"
          className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Table>
            <TableCaption className="sr-only">Demo revision pass rates by split</TableCaption>
            <TableHeader>
              <TableRow>
                {["Split", "Tasks", "Passed", "Pass rate"].map((h) => (
                  <TableHead key={h} className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
                    {h}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {["train", "val", "test"].map((split) => {
                const run = bySplit[split];
                return (
                  <TableRow key={split}>
                    <TableCell className="font-medium capitalize">
                      {split}
                      {split === "test" && (
                        <span className="ml-2 text-xs font-normal text-text-secondary">
                          directional, n=10
                        </span>
                      )}
                      {split === "test" && run && (
                        <Button
                          type="button"
                          variant="link"
                          size="xs"
                          className="ml-2 px-0"
                          onClick={onCompare}
                        >
                          Compare with train/val
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">{run ? fmtCount(run.task_count) : "not run yet"}</TableCell>
                    <TableCell className="tabular-nums">{run ? fmtCount(run.pass_count) : ""}</TableCell>
                    <TableCell className="min-w-[220px]">
                      {run ? (
                        <IntervalBar
                          passed={run.pass_count ?? 0}
                          total={run.task_count ?? 0}
                          low={run.wilson_low}
                          high={run.wilson_high}
                        />
                      ) : (
                        <span className="text-sm text-text-secondary">
                          Not run yet. Runs once, on the final promoted revision.
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
