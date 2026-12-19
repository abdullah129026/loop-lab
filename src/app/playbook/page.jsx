"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { DiffViewer } from "@/components/diff-viewer";
import { RevisionStrip } from "@/components/revision-strip";
import { VerdictBadge } from "@/components/verdict-badge";
import { Banner, EmptyState, LoadingSkeleton, PageHeader, Shell } from "@/components/shell";
import { api, capture } from "@/lib/api";
import { fmtTokens, revisionVerdict, shortHash } from "@/lib/format";

// Playbook (DESIGN-COPY 7.1): current playbook, strip, revisions
// list, compare dialog, start iteration.
export default function PlaybookPage() {
  const router = useRouter();
  const [playbook, setPlaybook] = useState(undefined);
  const [revisions, setRevisions] = useState([]);
  const [iterations, setIterations] = useState([]);
  const [error, setError] = useState(null);
  const [showFull, setShowFull] = useState(false);
  const [selected, setSelected] = useState(null);
  const [compare, setCompare] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    const [pbRes, revRes, itRes] = await Promise.all([
      api("/api/playbook"),
      api("/api/revisions"),
      api("/api/iterations"),
    ]);
    if (!pbRes.ok) {
      setPlaybook(null);
      setError(
        pbRes.status === 503
          ? "The database is not connected yet. The playbook appears here once Supabase is wired at deploy."
          : pbRes.error
      );
    } else {
      setPlaybook(pbRes.data.playbook);
    }
    if (revRes.ok) setRevisions(revRes.data.revisions || []);
    if (itRes.ok) setIterations(itRes.data.iterations || []);
  }, []);

  // Initial fetch: state lands after the await, not synchronously.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const activeIteration = iterations.find(
    (i) => i.status === "queued" || i.status === "running"
  );
  useEffect(() => {
    if (!activeIteration) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [activeIteration, load]);

  async function startIteration() {
    setStarting(true);
    const res = await api("/api/iterations", { method: "POST", body: "{}" });
    setStarting(false);
    if (!res.ok) return toast.error(res.error);
    toast("Iteration started: reflect, curate, replay");
    capture("run_created", { split: "val", revision: playbook?.version });
    await load();
  }

  const stripNodes = useMemo(() => {
    const nodes = [
      {
        version: "v0",
        verdict: "baseline",
        gain: 0,
        noise: 0,
        cost: "baseline",
        costCap: "cap",
        time: "baseline band",
        timeCap: "measured",
      },
    ];
    for (const rev of [...revisions].reverse()) {
      if (rev.version == null || rev.version === 0) continue;
      nodes.push({
        version: `v${rev.version}`,
        verdict: revisionVerdict(rev.status, rev.gain).strip,
        gain: rev.gain ?? 0,
        noise: rev.noise_at_decision ?? "not measured",
        cost: rev.run_config?.tokens_used
          ? `${fmtTokens(rev.run_config.tokens_used)} tokens`
          : "see runs",
        costCap: "cap",
        time: "see runs",
        timeCap: "baseline band",
        reason: rev.drop_reason,
      });
    }
    return nodes;
  }, [revisions]);

  function toggleCompare(version) {
    setCompare((c) =>
      c.includes(version) ? c.filter((v) => v !== version) : [...c.slice(-1), version]
    );
  }

  const compareRevs = compare
    .map((v) => revisions.find((r) => r.version === v))
    .filter(Boolean);

  return (
    <Shell signedIn>
      <PageHeader
        eyebrow="Playbook"
        title="Playbook"
        sentence="The current promoted playbook and every revision the loop proposed, kept or dropped, with reasons."
        actions={
          <Button type="button" disabled={starting || Boolean(activeIteration)} onClick={startIteration}>
            {starting && <Loader2 className="animate-spin" aria-hidden="true" />}
            {revisions.length === 0 ? "Start iteration 1" : "Start next iteration"}
          </Button>
        }
      />

      {error && <Banner kind="error" className="mb-4">{error}</Banner>}
      {activeIteration && (
        <Banner kind="info" className="mb-4">
          Iteration {activeIteration.status}: step {activeIteration.step || "reflect"}.
          Reflect, curate, replay run in that order; this page refreshes as it moves.
        </Banner>
      )}

      {playbook === undefined ? (
        <LoadingSkeleton label="Loading the playbook">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </LoadingSkeleton>
      ) : (
        <div className="flex flex-col gap-8">
          {playbook && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-3">
                  <CardTitle>
                    Current playbook <span className="font-mono">v{playbook.version}</span>
                  </CardTitle>
                  <span className="font-mono text-xs text-text-secondary">
                    {shortHash(playbook.content_hash)}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <pre className="overflow-x-auto whitespace-pre-wrap rounded-md border border-border bg-surface p-4 font-mono text-xs leading-5">
                  {showFull
                    ? playbook.full_text
                    : playbook.full_text.split("\n").slice(0, 8).join("\n")}
                </pre>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="mt-2 px-0"
                  aria-expanded={showFull}
                  onClick={() => setShowFull((s) => !s)}
                >
                  {showFull ? "Show less" : "Show full playbook"}
                </Button>
                <p className="mt-1 text-xs text-text-secondary">
                  Read-only. Revisions come from the Curator; hand-editing is out in v1.
                </p>
              </CardContent>
            </Card>
          )}

          <section aria-label="Revision timeline">
            <RevisionStrip
              revisions={stripNodes}
              selected={selected}
              onSelect={(v) => {
                setSelected(v);
                document
                  .getElementById(`revision-${v}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
            />
          </section>

          <section aria-label="Revisions">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Revisions</h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={compareRevs.length !== 2}
                onClick={() => {
                  setCompareOpen(true);
                  capture("revision_compared", {
                    revision_a: compareRevs[0].version,
                    revision_b: compareRevs[1].version,
                  });
                }}
              >
                Compare{compare.length > 0 ? ` (${compare.length} selected)` : ""}
              </Button>
            </div>
            {revisions.length === 0 ? (
              <EmptyState
                title="Only the baseline playbook"
                sentence="No iteration has run yet. The first one reflects on baseline failures, curates one delta, and replays it."
                action={
                  <Button type="button" disabled={starting} onClick={startIteration}>
                    Start iteration 1
                  </Button>
                }
              />
            ) : (
              <div className="flex flex-col gap-4">
                {revisions.map((rev) => {
                  const verdict = revisionVerdict(rev.status, rev.gain);
                  return (
                    <Card key={rev.id} id={`revision-v${rev.version}`}>
                      <CardContent className="flex flex-col gap-3 pt-6">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-mono font-semibold">v{rev.version}</span>
                          <VerdictBadge tone={verdict.tone}>{verdict.word}</VerdictBadge>
                          {rev.gain != null && (
                            <span className="text-sm tabular-nums text-text-secondary">
                              {rev.gain > 0 ? `+${rev.gain}` : rev.gain} tasks on val
                              (noise ±{rev.noise_at_decision ?? "not measured"})
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-sm text-text-secondary">
                            {rev.leak_check_passed ? (
                              <ShieldCheck className="size-4 text-pass" aria-hidden="true" />
                            ) : (
                              <ShieldAlert className="size-4 text-fail" aria-hidden="true" />
                            )}
                            {rev.leak_check_passed == null
                              ? "leak check not run yet"
                              : rev.leak_check_passed
                                ? "leak check passed"
                                : "leak check failed"}
                          </span>
                        </div>
                        {rev.status === "dropped" && rev.drop_reason && (
                          <p className="text-sm leading-6 text-fail">{rev.drop_reason}</p>
                        )}
                        {rev.leak_check_passed === false && (
                          <Banner kind="error">
                            Revision never promoted. The leak check found a canary
                            string in the playbook or prompts.
                          </Banner>
                        )}
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            render={<Link href={`/playbook/${rev.version}`} />}
                          >
                            View diff
                          </Button>
                          <Button
                            type="button"
                            variant={compare.includes(rev.version) ? "secondary" : "ghost"}
                            size="sm"
                            aria-pressed={compare.includes(rev.version)}
                            onClick={() => toggleCompare(rev.version)}
                          >
                            {compare.includes(rev.version) ? "Selected for compare" : "Select to compare"}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Compare revisions</DialogTitle>
            <DialogDescription>
              Gain, noise, verdict, and the delta each revision added.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-6 md:grid-cols-2">
            {compareRevs.map((rev) => {
              const verdict = revisionVerdict(rev.status, rev.gain);
              return (
                <div key={rev.id} className="flex flex-col gap-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">v{rev.version}</span>
                    <VerdictBadge tone={verdict.tone}>{verdict.word}</VerdictBadge>
                  </div>
                  <p className="text-sm tabular-nums text-text-secondary">
                    Gain {rev.gain ?? "not measured"} tasks, noise ±
                    {rev.noise_at_decision ?? "not measured"}.
                    {rev.drop_reason ? ` ${rev.drop_reason}` : ""}
                  </p>
                  <DiffViewer deltaText={rev.delta_text} />
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
