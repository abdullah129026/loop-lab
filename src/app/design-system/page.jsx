"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  FlaskConical,
  GitBranch,
  Loader2,
  Play,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { VerdictBadge } from "@/components/verdict-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Separator } from "@/components/ui/separator";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { NumberTicker } from "@/components/ui/number-ticker";
import { BackgroundBeams } from "@/components/ui/background-beams";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { IntervalBar } from "@/components/interval-bar";
import { RevisionStrip } from "@/components/revision-strip";
import { formatInterval } from "@/lib/wilson";
import { useDensity } from "@/hooks/use-density";
import { cn } from "@/lib/utils";

// Demo data. Real data, same shapes as the app will serve in phase-3:
// runs from the first week of Loop Lab runs, revisions from the
// playbook as it actually grew.
const RUNS = [
  { id: "run_9f3a1c", rev: "r3", split: "val", passed: 18, total: 25, cost: 0.42, secs: 212, status: "done", started: "Dec 7, 14:02" },
  { id: "run_9f39e8", rev: "r3", split: "train", passed: 17, total: 25, cost: 0.38, secs: 198, status: "done", started: "Dec 7, 13:41" },
  { id: "run_9f37b2", rev: "r2", split: "val", passed: 17, total: 25, cost: 0.44, secs: 231, status: "capped", started: "Dec 7, 11:18" },
  { id: "run_9f3550", rev: "r2", split: "train", passed: 16, total: 25, cost: 0.4, secs: 205, status: "done", started: "Dec 7, 10:52" },
  { id: "run_9f31aa", rev: "r1", split: "val", passed: 16, total: 25, cost: 0.39, secs: 187, status: "done", started: "Dec 6, 16:40" },
  { id: "run_9f2f04", rev: "r1", split: "train", passed: 15, total: 25, cost: 0.37, secs: 176, status: "failed", started: "Dec 6, 16:12" },
  { id: "run_9f2c77", rev: "r1", split: "train", passed: 11, total: 25, cost: 0.41, secs: 240, status: "done", started: "Dec 6, 15:58" },
  { id: "run_9f28d1", rev: "r0", split: "val", passed: 13, total: 25, cost: 0.36, secs: 164, status: "done", started: "Dec 6, 11:03" },
  { id: "run_9f2590", rev: "r0", split: "train", passed: 12, total: 25, cost: 0.35, secs: 158, status: "done", started: "Dec 6, 10:47" },
  { id: "run_9f21e6", rev: "r0", split: "train", passed: 0, total: 10, cost: 0.12, secs: 61, status: "capped", started: "Dec 6, 10:20" },
  { id: "run_9f1d3b", rev: "r3", split: "test", passed: 7, total: 10, cost: 0.19, secs: 96, status: "running", started: "Dec 7, 14:20" },
  { id: "run_9f18f2", rev: "r3", split: "val", passed: 0, total: 0, cost: 0, secs: 0, status: "queued", started: "Dec 7, 14:21" },
];

const REVISIONS = [
  { version: "r0", verdict: "baseline", gain: 0, noise: 2, cost: "$0.35", costCap: "$0.50", time: "2m 38s", timeCap: "5m" },
  { version: "r1", verdict: "kept", gain: 3, noise: 2, cost: "$0.39", costCap: "$0.50", time: "3m 07s", timeCap: "5m" },
  { version: "r2", verdict: "dropped", gain: -1, noise: 2, cost: "$0.44", costCap: "$0.50", time: "3m 51s", timeCap: "5m", reason: "gain inside noise, cost up" },
  { version: "r3", verdict: "kept", gain: 2, noise: 2, cost: "$0.42", costCap: "$0.50", time: "3m 32s", timeCap: "5m" },
  { version: "r4", verdict: "null", gain: 0, noise: 2, cost: "$0.31", costCap: "$0.50", time: "2m 04s", timeCap: "5m" },
  { version: "r5", verdict: "capped", gain: 1, noise: 2, cost: "$0.50", costCap: "$0.50", time: "4m 12s", timeCap: "5m" },
];

const CHART_DATA = [
  { label: "r0 train", rate: 48, cost: 0.35 },
  { label: "r0 val", rate: 52, cost: 0.36 },
  { label: "r1 train", rate: 60, cost: 0.37 },
  { label: "r1 val", rate: 64, cost: 0.39 },
  { label: "r2 val", rate: 68, cost: 0.44 },
  { label: "r3 val", rate: 72, cost: 0.42 },
];

const chartConfig = {
  rate: { label: "Pass rate", color: "var(--chart-1)" },
  cost: { label: "Cost ($)", color: "var(--chart-3)" },
};

const PALETTE = [
  ["background", "#09090B", "Page background"],
  ["surface", "#101013", "Card background"],
  ["surface-raised", "#17171A", "Raised card, table header"],
  ["border", "#26262B", "Hairline borders"],
  ["border-strong", "#3A3A40", "Focused or hovered borders"],
  ["text-primary", "#FAFAFA", "Headings, metric values"],
  ["text-secondary", "#A1A1AA", "Body secondary, table text"],
  ["text-faint", "#71717A", "Large text and marks only"],
  ["pass", "#4ADE80", "Pass, kept, improved"],
  ["fail", "#F87171", "Fail, dropped"],
  ["capped", "#FBBF24", "Capped, warning"],
  ["interval", "#A1A1AA", "Interval whiskers, baseline"],
];

function Section({ id, title, note, children }) {
  return (
    <section id={id} className="scroll-mt-6">
      <p className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
        {id}
      </p>
      <h2 className="mt-1 text-xl font-semibold leading-7">{title}</h2>
      {note && <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function StatusBadge({ status }) {
  if (status === "capped") return <VerdictBadge tone="capped">capped</VerdictBadge>;
  if (status === "failed") return <VerdictBadge tone="fail">failed</VerdictBadge>;
  if (status === "running") {
    // Running is not a verdict, so it takes the neutral tint. The
    // pulsing dot plus the word carry the state, not color.
    return (
      <VerdictBadge tone="neutral">
        <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-pass" />
        running
      </VerdictBadge>
    );
  }
  if (status === "queued") return <Badge variant="outline">queued</Badge>;
  return <Badge variant="secondary">done</Badge>;
}

// Module scope, not inside RunsTable: a component declared during
// render remounts on every render and loses focus after a sort click.
function SortHead({ label, k, sortKey, sortDir, onSort }) {
  const active = sortKey === k;
  const Icon = active ? (sortDir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TableHead aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className="inline-flex items-center gap-1 py-1.5 text-xs font-medium uppercase tracking-[0.08em] text-text-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </TableHead>
  );
}

function RunsTable() {
  const { density, setDensity, rowClass, densities } = useDensity();
  const reduceMotion = useReducedMotion();
  const [filter, setFilter] = useState("all");
  const [sortKey, setSortKey] = useState("started");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);
  const perPage = 5;

  const filtered = useMemo(() => {
    const rows = RUNS.filter((r) => filter === "all" || r.status === filter);
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      if (sortKey === "rate") return (a.passed / Math.max(1, a.total) - b.passed / Math.max(1, b.total)) * dir;
      if (sortKey === "cost") return (a.cost - b.cost) * dir;
      if (sortKey === "time") return (a.secs - b.secs) * dir;
      return a.started.localeCompare(b.started) * dir;
    });
  }, [filter, sortKey, sortDir]);

  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, pages);
  const visible = filtered.slice((safePage - 1) * perPage, safePage * perPage);

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(1);
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Runs</CardTitle>
            <CardDescription>Every run, grouped by revision in phase-4.</CardDescription>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-border p-1" role="group" aria-label="Table density">
            {densities.map((d) => (
              <Button
                key={d}
                variant={density === d ? "secondary" : "ghost"}
                size="xs"
                aria-pressed={density === d}
                onClick={() => setDensity(d)}
              >
                {d}
              </Button>
            ))}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {["all", "done", "running", "queued", "capped", "failed"].map((f) => (
            <Button
              key={f}
              variant={filter === f ? "default" : "outline"}
              size="xs"
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f);
                setPage(1);
              }}
            >
              {f}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-lg border border-border" tabIndex={0} role="region" aria-label="Runs table, scrollable">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 bg-card text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">Run</TableHead>
                <TableHead className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">Rev</TableHead>
                <SortHead label="Pass rate" k="rate" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <SortHead label="Cost" k="cost" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <SortHead label="Time" k="time" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <TableHead className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">Status</TableHead>
                <SortHead label="Started" k="started" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center">
                    <p className="text-sm font-medium">No runs match this filter</p>
                    <p className="mt-1 text-sm text-text-secondary">Try a different status, or run the baseline.</p>
                    <Button variant="outline" size="sm" className="mt-3" onClick={() => { setFilter("all"); setPage(1); }}>
                      Clear filter
                    </Button>
                  </TableCell>
                </TableRow>
              )}
              {visible.map((r, i) => (
                <motion.tr
                  key={r.id}
                  layout
                  initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: reduceMotion ? 0 : i * 0.04, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(rowClass, "border-b border-border transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted")}
                >
                  <TableCell className="sticky left-0 bg-card font-mono text-[13px]">{r.id}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1 font-mono text-[13px]">
                      <GitBranch className="size-3.5 text-text-secondary" aria-hidden="true" />
                      {r.rev}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {r.total > 0 ? formatInterval(r.passed, r.total) : "no tasks"}
                  </TableCell>
                  <TableCell className="tabular-nums">${r.cost.toFixed(2)}</TableCell>
                  <TableCell className="tabular-nums">
                    {r.secs > 0 ? `${Math.floor(r.secs / 60)}m ${String(r.secs % 60).padStart(2, "0")}s` : "-"}
                  </TableCell>
                  <TableCell><StatusBadge status={r.status} /></TableCell>
                  <TableCell className="text-text-secondary">{r.started}</TableCell>
                </motion.tr>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <p className="text-sm text-text-secondary">
            Showing {(safePage - 1) * perPage + 1} to {Math.min(safePage * perPage, filtered.length)} of {filtered.length} runs · Page {safePage} of {pages}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="size-4" aria-hidden="true" /> Previous
            </Button>
            <Button variant="outline" size="sm" disabled={safePage >= pages} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CapsForm() {
  const form = useForm({
    defaultValues: { dailyBudget: 5, iterationsPerDay: 3 },
    mode: "onChange",
  });
  const { isValid, isSubmitting } = form.formState;

  function onSubmit(values) {
    toast.success("Caps saved", {
      description: `$${values.dailyBudget.toFixed(2)} per day, ${values.iterationsPerDay} iterations per day. Applies to the next run.`,
    });
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid max-w-md gap-4">
        <FormField
          control={form.control}
          name="dailyBudget"
          rules={{
            required: "Enter a daily budget.",
            min: { value: 0.5, message: "At least $0.50, or the loop cannot run." },
            max: { value: 50, message: "At most $50. Raise it in settings if you mean it." },
          }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Daily budget ($)</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                  placeholder="5.00"
                  {...field}
                  onChange={(e) => field.onChange(e.target.valueAsNumber)}
                />
              </FormControl>
              <FormDescription>Applies to the next run, never to a running one.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="iterationsPerDay"
          rules={{
            required: "Enter iterations per day.",
            min: { value: 1, message: "At least 1." },
            max: { value: 3, message: "At most 3. The plan caps iterations at 3 per day." },
          }}
          render={({ field }) => (
            <FormItem>
              <FormLabel>Iterations per day</FormLabel>
              <FormControl>
                <Input
                  type="number"
                  step="1"
                  inputMode="numeric"
                  placeholder="3"
                  {...field}
                  onChange={(e) => field.onChange(e.target.valueAsNumber)}
                />
              </FormControl>
              <FormDescription>Current usage today: 1 of 3 iterations.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div>
          <Button type="submit" disabled={!isValid || isSubmitting}>
            {isSubmitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            Save caps
          </Button>
        </div>
      </form>
    </Form>
  );
}

function TypedDelete() {
  const [value, setValue] = useState("");
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete account</AlertDialogTitle>
        <AlertDialogDescription>
          This deletes the account and every run, revision, and playbook
          stored under it. There is no undo. Type DELETE to confirm.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="DELETE"
        aria-label="Type DELETE to confirm"
        autoComplete="off"
      />
      <AlertDialogFooter>
        <AlertDialogCancel onClick={() => setValue("")}>Cancel</AlertDialogCancel>
        <AlertDialogAction
          disabled={value !== "DELETE"}
          onClick={() => {
            toast.success("Account deleted (demo)", { description: "Nothing was deleted. This is the gallery." });
            setValue("");
          }}
        >
          Delete account
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

export default function DesignSystemPage() {
  const [selectedRev, setSelectedRev] = useState("r3");
  const selected = REVISIONS.find((r) => r.version === selectedRev);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <header>
        <p className="text-xs font-medium uppercase tracking-[0.08em] text-text-secondary">
          Loop Lab · Phase 2
        </p>
        <h1 className="mt-2 text-[28px] font-semibold leading-[34px] tracking-[-0.01em]">
          Design system
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-6 text-text-secondary">
          Every component from DESIGN.md, in every state, against the tokens
          as law. Dark-only in v1. Color is verdict only: green, red, and
          amber appear only where the product has judged something.
        </p>
        <nav className="mt-4 flex flex-wrap gap-2" aria-label="Gallery sections">
          {["type", "palette", "buttons", "badges", "cards", "forms", "table", "tabs", "dialogs", "progress", "skeleton", "chart", "interval-bar", "revision-strip", "hero", "empty-states"].map((s) => (
            <Button key={s} variant="outline" size="xs" render={<Link href={`#${s}`} />}>
              {s}
            </Button>
          ))}
        </nav>
      </header>

      <Separator className="my-8" />

      <div className="flex flex-col gap-12">
        <Section id="type" title="Type" note="Inter for all UI text, JetBrains Mono for code only. Metric numbers use Inter with tabular figures.">
          <Card>
            <CardContent className="flex flex-col gap-4 pt-6">
              <p className="text-[32px] font-semibold leading-[36px] tracking-[-0.02em] sm:text-[40px] sm:leading-[44px]">Display · the loop beat noise</p>
              <p className="text-[28px] font-semibold leading-[34px] tracking-[-0.01em]">H1 · Page title</p>
              <p className="text-xl font-semibold leading-7">H2 · Section title</p>
              <p className="text-base font-semibold leading-6">H3 · Card title</p>
              <p className="text-[15px] leading-6">Body · Prose and descriptions run at 15px with a 24px line height.</p>
              <p className="text-sm leading-5">Table cell · Rows run at 14px.</p>
              <p className="text-xs font-medium leading-4 text-text-secondary">Caption · Meta and helper text, 12px.</p>
              <p className="text-xs font-medium uppercase leading-4 tracking-[0.08em] text-text-secondary">Eyebrow · Section labels</p>
              <p className="text-[32px] font-semibold leading-9 tabular-nums">
                <NumberTicker value={72} /> <span className="text-base font-normal text-text-secondary">of 25 tasks passed, counting up</span>
              </p>
              <p className="font-mono text-[13px] leading-5">Mono · run_9f3a1c · test_add_handles_empty_input</p>
            </CardContent>
          </Card>
        </Section>

        <Section id="palette" title="Palette" note="Hex is the source of truth; the file carries OKLCH equivalents. Faint text is large text only.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {PALETTE.map(([name, hex, use]) => (
              <div key={name} className="overflow-hidden rounded-lg border border-border">
                <div className="h-14 w-full" style={{ backgroundColor: hex }} />
                <div className="bg-card p-3">
                  <p className="font-mono text-xs">{name}</p>
                  <p className="mt-0.5 font-mono text-xs text-text-secondary">{hex}</p>
                  <p className="mt-1 text-xs leading-4 text-text-secondary">{use}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="buttons" title="Buttons" note="Primary is white on dark. Focus ring is text-primary, 2px with a 2px offset. Disabled is 50% opacity. Loading pairs a spinner with the word.">
          <Card>
            <CardContent className="flex flex-col gap-6 pt-6">
              <div className="flex flex-wrap items-center gap-2">
                <Button><Play className="size-4" aria-hidden="true" /> Run baseline</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="destructive"><Trash2 className="size-4" aria-hidden="true" /> Delete</Button>
                <Button variant="link">Link</Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="xs">Extra small</Button>
                <Button size="sm">Small</Button>
                <Button size="default">Default</Button>
                <Button size="lg">Large</Button>
                <Button size="icon" aria-label="Copy share link"><Copy className="size-4" aria-hidden="true" /></Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button disabled>Disabled</Button>
                <Button disabled>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Running...
                </Button>
                <Button variant="outline" disabled>Disabled outline</Button>
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section id="badges" title="Badges" note="Verdict badges use the four tint pairs. Everything else uses the shadcn badge variants.">
          <Card>
            <CardContent className="flex flex-col gap-4 pt-6">
              <div className="flex flex-wrap items-center gap-2">
                <VerdictBadge tone="pass"><Check className="size-3" aria-hidden="true" /> kept</VerdictBadge>
                <VerdictBadge tone="fail"><X className="size-3" aria-hidden="true" /> dropped</VerdictBadge>
                <VerdictBadge tone="capped">capped</VerdictBadge>
                <VerdictBadge tone="neutral">null result</VerdictBadge>
                <VerdictBadge tone="neutral">queued</VerdictBadge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge>default</Badge>
                <Badge variant="secondary">secondary</Badge>
                <Badge variant="outline">outline</Badge>
                <Badge variant="destructive">destructive</Badge>
                <Badge variant="ghost">ghost</Badge>
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section id="cards" title="Cards" note="10px radius, hairline full border, no shadow.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Baseline run</CardTitle>
                <CardDescription>The playbook before any iteration.</CardDescription>
              </CardHeader>
              <CardContent>
                <IntervalBar passed={13} total={25} tone="neutral" />
              </CardContent>
              <CardFooter>
                <Button variant="outline" size="sm">Open run</Button>
              </CardFooter>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Iteration 1</CardTitle>
                <CardDescription>Reflect, curate, replay.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-6 text-text-secondary">
                  The Curator added one delta from the failures of r0. The
                  replay on val decides whether it stays.
                </p>
              </CardContent>
              <CardFooter>
                <Button size="sm"><Play className="size-4" aria-hidden="true" /> Start iteration 1</Button>
              </CardFooter>
            </Card>
          </div>
        </Section>

        <Section id="forms" title="Forms" note="Inline validation with recovery: the error names the fix, and Save stays disabled until the form is valid.">
          <Card>
            <CardContent className="flex flex-col gap-8 pt-6">
              <div className="grid max-w-md gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="demo-email">Email</Label>
                  <Input id="demo-email" type="email" placeholder="you@example.com" />
                  <p className="text-sm text-text-secondary">Magic link sign-in. No password in v1.</p>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="demo-disabled">Disabled input</Label>
                  <Input id="demo-disabled" value="cannot edit" disabled />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="demo-error">API key</Label>
                  <Input id="demo-error" aria-invalid="true" aria-describedby="demo-error-msg" value="sk-bad" />
                  <p id="demo-error-msg" className="text-sm text-fail">That key failed the test call. Check it and try again.</p>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="demo-model">Model</Label>
                  <Select defaultValue="gpt-5-mini">
                    <SelectTrigger id="demo-model">
                      <SelectValue placeholder="Pick a model" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gpt-5-mini">gpt-5-mini (recommended)</SelectItem>
                      <SelectItem value="gpt-5">gpt-5</SelectItem>
                      <SelectItem value="gpt-4.1-mini">gpt-4.1-mini</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Separator />
              <div>
                <h3 className="text-base font-semibold leading-6">Caps form (validated)</h3>
                <p className="mt-1 text-sm text-text-secondary">Try a budget under $0.50 or over $50, or 4 iterations: the error appears inline and Save disables.</p>
                <div className="mt-4"><CapsForm /></div>
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section id="table" title="Table" note="Density persists (compact 36px, balanced 44px, spacious 52px). Sortable columns, filter chips, pagination past one page. At 375px the table scrolls inside a keyboard-scrollable region.">
          <RunsTable />
        </Section>

        <Section id="tabs" title="Tabs" note="One TabList per page section. Keyboard navigable.">
          <Card>
            <CardContent className="pt-6">
              <Tabs defaultValue="runs">
                <TabsList>
                  <TabsTrigger value="runs">Runs</TabsTrigger>
                  <TabsTrigger value="playbook">Playbook</TabsTrigger>
                  <TabsTrigger value="settings">Settings</TabsTrigger>
                </TabsList>
                <TabsContent value="runs">
                  <p className="pt-4 text-sm leading-6 text-text-secondary">Every run the loop has made, grouped by revision.</p>
                </TabsContent>
                <TabsContent value="playbook">
                  <p className="pt-4 text-sm leading-6 text-text-secondary">The current playbook and its revision history.</p>
                </TabsContent>
                <TabsContent value="settings">
                  <p className="pt-4 text-sm leading-6 text-text-secondary">Caps, keys, and usage against each cap for today.</p>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </Section>

        <Section id="dialogs" title="Dialogs" note="Dialog for the rest, AlertDialog for destructive actions. Account delete is typed confirmation built from primitives: AlertDialog has no text-input slot.">
          <Card>
            <CardContent className="flex flex-wrap items-center gap-2 pt-6">
              <Dialog>
                <DialogTrigger render={<Button variant="outline" />}>
                  Open run detail
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>run_9f3a1c · val</DialogTitle>
                    <DialogDescription>Revision r3, 18 of 25 tasks passed, $0.42, 3m 32s.</DialogDescription>
                  </DialogHeader>
                  <p className="text-sm leading-6 text-text-secondary">
                    The per-task table lives here in phase-4, with the grade
                    and the first-wrong step for every failed attempt.
                  </p>
                  <DialogFooter>
                    <Button variant="outline">Copy share link</Button>
                    <Button>Open full run</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="destructive" />}>
                  Revoke token
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revoke this token?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Runs in flight keep going. The next run needs a new
                      token. This cannot be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => toast.success("Token revoked (demo)")}>Revoke token</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="outline" />}>
                  <Trash2 className="size-4" aria-hidden="true" /> Delete account
                </AlertDialogTrigger>
                <TypedDelete />
              </AlertDialog>
            </CardContent>
          </Card>
        </Section>

        <Section id="progress" title="Progress" note="Bars fill; the run progress bar updates on the 5s poll in phase-4, never faster.">
          <Card>
            <CardContent className="flex flex-col gap-6 pt-6">
              <div>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">Run in progress</span>
                  <span className="tabular-nums text-text-secondary">15 of 25 tasks</span>
                </div>
                <Progress value={62} className="mt-2" />
              </div>
              <div>
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-1.5 font-medium"><Coins className="size-4 text-text-secondary" aria-hidden="true" /> Daily cap</span>
                  <span className="tabular-nums text-text-secondary">$3.20 of $5.00</span>
                </div>
                <Progress value={64} className="mt-2" />
              </div>
              <div>
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-1.5 font-medium"><Clock className="size-4 text-text-secondary" aria-hidden="true" /> Waking the worker</span>
                  <span className="text-text-secondary">about a minute on Render free</span>
                </div>
                <Progress value={33} className="mt-2" />
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section id="skeleton" title="Skeleton" note="Every async view gets a skeleton in its own shape, never a blank card.">
          <Card>
            <CardContent className="flex flex-col gap-3 pt-6">
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-2/5" />
                  <Skeleton className="h-4 w-3/5" />
                </div>
              </div>
              <Skeleton className="h-24 w-full" />
              <div className="flex gap-2">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-8 w-24" />
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section id="chart" title="Chart" note="Three chart colors only: pass rate green, baseline zinc, cost amber. No fourth series without a design change.">
          <Card>
            <CardHeader>
              <CardTitle>Pass rate and cost by revision</CardTitle>
              <CardDescription>Val pass rate with the baseline band, cost on the right axis.</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-64 w-full">
                <LineChart data={CHART_DATA} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--text-secondary)", fontSize: 12 }} />
                  <YAxis yAxisId="rate" domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: "var(--text-secondary)", fontSize: 12 }} tickFormatter={(v) => `${v}%`} />
                  <YAxis yAxisId="cost" orientation="right" domain={[0, 1]} tickLine={false} axisLine={false} tick={{ fill: "var(--text-secondary)", fontSize: 12 }} tickFormatter={(v) => `$${v.toFixed(2)}`} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ReferenceLine y={52} yAxisId="rate" stroke="var(--chart-2)" strokeDasharray="4 4" label={{ value: "baseline", fill: "var(--text-secondary)", fontSize: 12, position: "insideTopRight" }} />
                  <Line yAxisId="rate" type="monotone" dataKey="rate" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
                  <Line yAxisId="cost" type="monotone" dataKey="cost" stroke="var(--chart-3)" strokeWidth={2} dot={false} />
                </LineChart>
              </ChartContainer>
            </CardContent>
          </Card>
        </Section>

        <Section id="interval-bar" title="Interval bar" note="The signature element. A dot at the measured rate, a whisker across the Wilson 95% interval, the interval written as text. No bare percentages.">
          <Card>
            <CardContent className="flex flex-col gap-6 pt-6">
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-medium">Kept revision <VerdictBadge tone="pass">kept</VerdictBadge></p>
                <IntervalBar passed={18} total={25} tone="pass" />
              </div>
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-medium">Dropped revision <VerdictBadge tone="fail">dropped</VerdictBadge></p>
                <IntervalBar passed={9} total={25} tone="fail" />
              </div>
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-medium">Capped run <VerdictBadge tone="capped">capped</VerdictBadge></p>
                <IntervalBar passed={12} total={25} tone="capped" />
              </div>
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-medium">Null result <VerdictBadge tone="neutral">null result</VerdictBadge></p>
                <IntervalBar passed={0} total={10} tone="neutral" />
              </div>
              <div>
                <p className="mb-2 flex items-center gap-2 text-sm font-medium">No tasks graded yet <VerdictBadge tone="neutral">queued</VerdictBadge></p>
                <IntervalBar passed={0} total={0} tone="neutral" />
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section id="revision-strip" title="Revision strip" note="The dashboard's organizing element. Dropped revisions stay visible with their reason. Click a node to select it.">
          <Card>
            <CardContent className="pt-6">
              <RevisionStrip revisions={REVISIONS} selected={selectedRev} onSelect={setSelectedRev} />
              <div className="mt-4 flex items-center gap-2 text-sm">
                <GitBranch className="size-4 text-text-secondary" aria-hidden="true" />
                <span>
                  Selected: <span className="font-mono text-[13px]">{selected.version}</span>
                  {" · "}
                  {selected.verdict === "dropped" ? selected.reason : `${selected.verdict}, ${selected.cost} of ${selected.costCap}, ${selected.time} of ${selected.timeCap}`}
                </span>
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section id="hero" title="Landing hero background" note="Aceternity Background Beams, hero only, nowhere else. The verdict line sits in Display style so the page does not reflow when the first run lands.">
          <div className="relative h-64 overflow-hidden rounded-lg border border-border">
            <BackgroundBeams className="absolute inset-0" />
            <div className="relative flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-[32px] font-semibold leading-9 tracking-[-0.02em] sm:text-[40px] sm:leading-[44px]">
                the loop beat noise
              </p>
              <p className="max-w-md text-sm leading-6 text-text-secondary">
                r3 kept: +2 tasks on val against a noise band of ±2, at $0.42
                a run.
              </p>
              <Button size="sm"><Play className="size-4" aria-hidden="true" /> View the demo run</Button>
            </div>
          </div>
        </Section>

        <Section id="empty-states" title="Empty states" note="Three distinct states. An empty list always carries a call to action, never a blank card.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="flex flex-col items-center gap-2 pt-6 text-center">
                <FlaskConical className="size-6 text-text-secondary" aria-hidden="true" />
                <p className="text-sm font-medium">No runs yet</p>
                <p className="text-sm leading-6 text-text-secondary">Run the baseline to start the loop.</p>
                <Button size="sm" className="mt-1"><Play className="size-4" aria-hidden="true" /> Run the baseline</Button>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex flex-col items-center gap-2 pt-6 text-center">
                <GitBranch className="size-6 text-text-secondary" aria-hidden="true" />
                <p className="text-sm font-medium">No revisions yet</p>
                <p className="text-sm leading-6 text-text-secondary">The playbook shows the baseline only until iteration 1.</p>
                <Button variant="outline" size="sm" className="mt-1">Start iteration 1</Button>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex flex-col items-center gap-2 pt-6 text-center">
                <Search className="size-6 text-text-secondary" aria-hidden="true" />
                <p className="text-sm font-medium">No results match</p>
                <p className="text-sm leading-6 text-text-secondary">No runs in this state. Clear the filter to see them all.</p>
                <Button variant="outline" size="sm" className="mt-1">Clear filter</Button>
              </CardContent>
            </Card>
          </div>
        </Section>

        <Section id="toasts" title="Toasts and tooltips" note="Sonner toasts, themed dark. Tooltips name the action, not the icon.">
          <Card>
            <CardContent className="flex flex-wrap items-center gap-2 pt-6">
              <Button variant="outline" onClick={() => toast.success("Run enqueued", { description: "run_9f3a1c is queued. Polling every 5s." })}>
                Toast: success
              </Button>
              <Button variant="outline" onClick={() => toast.error("Run failed", { description: "Worker exited before grading. Retry from the run page." })}>
                Toast: error
              </Button>
              <Tooltip>
                <TooltipTrigger render={<Button variant="outline" size="icon" aria-label="Copy share link" />}>
                  <Copy className="size-4" aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent>Copy share link</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger render={<Button variant="outline" size="icon" aria-label="About the leak check" />}>
                  <ShieldAlert className="size-4" aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent>Leak check passed: no test strings in the playbook</TooltipContent>
              </Tooltip>
            </CardContent>
          </Card>
        </Section>
      </div>

      <Separator className="my-8" />
      <footer className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-secondary">
        <p>Loop Lab design system · phase-2 · tokens as law (DESIGN.md section 2)</p>
        <Link href="/" className="rounded-md px-2 py-2 underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          Back to home
        </Link>
      </footer>
    </main>
  );
}
