"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DiffViewer } from "@/components/diff-viewer";
import { VerdictBadge } from "@/components/verdict-badge";
import { Banner, EmptyState, LoadingSkeleton, PageHeader, Shell } from "@/components/shell";
import { api, capture } from "@/lib/api";
import { revisionVerdict, shortRunId } from "@/lib/format";

// Revision detail (DESIGN-COPY 7.2): verdict first, then the diff,
// then the run it came from. Nothing about a dropped revision hides.
export default function RevisionDetailPage({ params }) {
  const { version } = use(params);
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [replaying, setReplaying] = useState(false);
  const viewedRef = useRef(false);

  useEffect(() => {
    let live = true;
    api(`/api/revisions/${version}`).then((res) => {
      if (!live) return;
      if (res.ok) setData(res.data);
      else setError(res.error);
    });
    return () => { live = false; };
  }, [version]);

  useEffect(() => {
    if (!data || viewedRef.current) return;
    viewedRef.current = true;
    capture("playbook_diff_opened", { revision: Number(version) });
  }, [data, version]);

  async function replay() {
    setReplaying(true);
    const res = await api("/api/runs", {
      method: "POST",
      body: JSON.stringify({ split: "val", playbook_id: data.playbook.id }),
    });
    setReplaying(false);
    if (!res.ok) return toast.error(res.error);
    toast("Replay enqueued");
    capture("run_replayed", {
      run_id: res.data.run.id,
      revision: Number(version),
      split: "val",
    });
    router.push(`/runs/${res.data.run.id}`);
  }

  if (!data && !error) {
    return (
      <Shell signedIn>
        <LoadingSkeleton label="Loading this revision">
          <Skeleton className="h-16 w-48" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </LoadingSkeleton>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell signedIn>
        <EmptyState
          headingLevel={1}
          title="Could not load this revision"
          sentence={error}
          action={
            <Button variant="outline" render={<Link href="/playbook" />}>
              Back to the playbook
            </Button>
          }
        />
      </Shell>
    );
  }

  const rev = data.revision;
  const verdict = rev
    ? revisionVerdict(rev.status, rev.gain)
    : { word: "baseline", tone: "neutral" };

  return (
    <Shell signedIn>
      <PageHeader
        eyebrow="Revision"
        title={`v${version}`}
        monoTitle
        sentence={
          rev
            ? "One delta, one verdict. The reason comes first."
            : "The baseline playbook. No delta, no verdict; every revision is measured against it."
        }
        actions={<VerdictBadge tone={verdict.tone}>{verdict.word}</VerdictBadge>}
      />

      <div className="flex flex-col gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Verdict</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {rev?.status === "dropped" && rev.drop_reason && (
              <p className="leading-6 text-fail">{rev.drop_reason}</p>
            )}
            {rev ? (
              <>
                <p className="tabular-nums leading-6">
                  Paired gain on val: {rev.gain ?? "not measured"} tasks, measured
                  noise ±{rev.noise_at_decision ?? "not measured"}.
                </p>
                <p className="inline-flex items-center gap-1.5 text-sm text-text-secondary">
                  {rev.leak_check_passed ? (
                    <ShieldCheck className="size-4 text-pass" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="size-4 text-fail" aria-hidden="true" />
                  )}
                  {rev.leak_check_passed == null
                    ? "Leak check not run yet."
                    : rev.leak_check_passed
                      ? "Leak check passed. No canary string in the playbook or prompts."
                      : "Leak check failed. A canary string was found; this revision was never promoted."}
                </p>
                {rev.leak_check_passed === false && (
                  <Banner kind="error">Revision never promoted.</Banner>
                )}
                {rev.gain === 0 && rev.status !== "dropped" && (
                  <p className="text-sm leading-6 text-text-secondary">
                    Null result: the gain did not clear the noise. That is a
                    valid outcome, shown with its interval on the runs.
                  </p>
                )}
              </>
            ) : (
              <p className="leading-6 text-text-secondary">
                Baseline runs measure the noise band. Revisions are kept only
                when their paired gain beats it.
              </p>
            )}
          </CardContent>
        </Card>

        <section aria-label="Playbook diff">
          <h2 className="mb-3 text-lg font-semibold">What the Curator added</h2>
          <DiffViewer
            deltaText={data.delta_text}
            parentText={data.parent_full_text}
            fullText={data.full_text}
          />
        </section>

        {rev?.based_on_run_id && (
          <section aria-label="Based on">
            <h2 className="mb-3 text-lg font-semibold">Based on</h2>
            <p className="leading-6 text-text-secondary">
              Reflected from run{" "}
              <Link
                href={`/runs/${rev.based_on_run_id}`}
                className="font-mono font-medium text-foreground hover:underline"
              >
                {shortRunId(rev.based_on_run_id)}
              </Link>
              . The failure cluster and lesson live with that run&apos;s
              reflections.
            </p>
          </section>
        )}

        <div>
          <Button type="button" disabled={replaying} onClick={replay}>
            {replaying ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw aria-hidden="true" />
            )}
            Replay this revision
          </Button>
        </div>
      </div>
    </Shell>
  );
}
