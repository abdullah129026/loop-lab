# Loop Lab - DESIGN-COPY.md (design-copy)

Status: design-copy done 2026-12-09, gate awaiting Abdullah's approval.
Repo: abdullah129026/loop-lab. Brief approved 2026-12-03.
Plan approved 2026-12-06 (PLAN.md). Design approved 2026-12-07
(DESIGN.md). Design system approved 2026-12-08 (phase-2).
Deadline: Sun 2026-12-13.

One line: run an agent, grade it, rewrite its playbook from the
failures, and prove the next run is better.

## How to read this file

This is the blueprint phase-4 builds from, in order. No product
screen gets built before its entry here exists. Every screen lists
its layout top to bottom, its sections, its states, and the exact
components and tokens it uses from the approved phase-2 system
(DESIGN.md, `src/components`, `/design-system` gallery).

Rules that apply to every screen:

- Tokens are law (DESIGN.md section 2). No new color, radius, or
  size. If a screen needs a token that is not in DESIGN.md, add it
  there first.
- Every pass rate renders through `IntervalBar` (`src/components/
  interval-bar.jsx`): dot, whisker, interval text. A bare
  percentage never appears on a results screen, in launch copy,
  or in the README.
- Color is verdict only. Chrome is monochrome zinc. Green, red,
  and amber appear only where the product has judged something.
- No colored one-sided accent border on any component (standing
  rule). Hairline full borders everywhere.
- Inter for all UI text, tabular figures for metric numbers.
  JetBrains Mono only for code, hashes, test names, and transcript
  excerpts.
- Lucide only, one icon per meaning (DESIGN.md 2.5). No emoji.
- Motion follows DESIGN.md 2.4: fast 150ms, medium 300ms,
  ease-out, reduced-motion off switch. Motion never carries
  information on its own.
- Focus ring on every interactive element: 2px, text-primary,
  2px offset. Visible on keyboard Tab.
- Tables follow the responsive-table pattern: a keyboard-scrollable
  region (`tabindex="0"`, `role="region"`, named by the caption),
  sticky header, sticky first column for the task or revision name
  at 375px, horizontal scroll instead of stacked cards. Sortable
  columns put a `<button>` inside the `<th>`, `aria-sort` on the
  sorted `<th>` only, direction shown with a decorative icon, and
  the reorder moves existing `<tr>` elements (never a re-render of
  the body). Sort state is announced once through a `role="status"`
  element, never with `aria-live` on the table.
- Dialogs use the shadcn Dialog (info) and AlertDialog
  (destructive) components from phase-2. Info dialogs light-dismiss
  (click outside or Esc). Destructive dialogs do not light-dismiss
  while a typed confirmation is dirty: Esc with unsaved input shows
  the discard guard instead of closing, per the project 5 rule
  carried into this blueprint.
- Forms validate after interaction: error text appears only once
  the user has committed a value (blur after edit) or tried to
  submit. Error text always says how to fix the problem, and it is
  listed in the field's `aria-describedby` only while invalid.
- Copy is plain developer voice. Short sentences. No filler words,
  no em dashes, no emoji, no grandiose claims.

## 1. Routes and auth boundary

Routes:

| Route | Who | Purpose |
|---|---|---|
| `/` | public | Landing with the embedded public demo run |
| `/dashboard` | signed in | Revision strip, chart, runs grouped by revision |
| `/runs/[id]` | signed in, or public when the run is public | Run detail: attempts, grades, cost, time |
| `/playbook` | signed in | Current playbook, revisions list |
| `/playbook/[version]` | signed in | Revision detail: diff, gain, noise, verdict |
| `/settings` | signed in | Caps, usage, account |
| `/login` | public | Magic link only |
| `/docs` | public | Method, reproduction, caps |
| `/terms`, `/privacy` | public | Legal, real content against the data inventory |
| `/design-system` | public | Phase-2 gallery, not a product screen |
| 404, error | public | Not-found and failure pages |

Auth boundary: signed-out visitors get the landing with the
embedded demo run. A signed-out visit to `/dashboard`,
`/playbook`, `/playbook/[version]`, or `/settings` redirects to
`/login?next=...`. A signed-out visit to `/runs/[id]` shows the
run only when `is_public` is true; otherwise it redirects to
`/login?next=/runs/[id]`. Sign-up is closed in v1: there is no
sign-up page, only the magic-link login. Only Abdullah's account
exists in v1.

There is no separate `/runs` list page. The dashboard carries
the runs list, grouped by revision (section 5).

## 2. Shared shells

### 2.1 Public shell (landing, run detail when public, login, docs, terms, privacy)

- Top bar: wordmark "Loop Lab" (text, no logo mark in v1),
  links: Method (`/docs`), Demo run (anchor to the demo run on
  the landing, or `/` when on another page), Sign in (`/login`).
  Signed-in visitors see Dashboard instead of Sign in.
- Max content width 1120px, centered, 20px side padding on
  mobile, 24px on desktop. Section gap 48px desktop, 32px
  mobile.
- Footer: one line of method ("Train/val/test split, paired
  replay, Wilson intervals, leak check"), links to Docs, Terms,
  Privacy, and the repo. No newsletter, no social links in v1.
- Background: `--background` (`#09090B`). No ambient motion
  except the landing hero beams (section 4).

### 2.2 Signed-in shell (dashboard, run detail, playbook, settings)

- Same top bar, plus nav links: Dashboard, Playbook, Settings.
  The current page is marked with `aria-current="page"` and a
  2px underline in text-primary, never with color alone.
- Same max width and spacing as the public shell. The dashboard
  is the widest page; it uses the same 1120px cap, not a wider
  one, so tables stay readable.
- A running run shows a persistent status line under the top bar
  while any run is running: "Run r-014 running, 12 of 25 attempts, $0.18 of $0.25". The line is a link to the run. It
  disappears when no run is running. It never blocks content.
- Toasts (sonner, forced dark) confirm actions: run enqueued,
  link copied, caps saved, account export ready. One line, no
  toast stack taller than three.

### 2.3 Page header pattern

Every signed-in page starts with the same header block:

1. Eyebrow (12px, uppercase, tracking 0.08em, text-secondary):
   the section name, for example "Dashboard" or "Playbook".
2. H1 (28px, 600): the page title, one line.
3. One sentence of body text (15px, text-secondary) saying what
   this page proves or does. No second paragraph.
4. Page actions on the right of the H1 row (desktop) or below it
   (mobile): the primary action first, for example "Run baseline"
   on the dashboard.

## 3. Shared patterns

### 3.1 Tables

All tables share this behavior, from the phase-2 system:

- Density switch (compact 36px, balanced 44px, spacious 52px),
  balanced default, persisted in `localStorage` under
  `ll-density` through the shared `useDensity` hook. The switch
  sits above the table on the right, as three small buttons
  labeled Compact, Balanced, Spacious (capitalized display text
  over the lowercase hook keys) with `aria-pressed` on the
  active one.
- Sortable columns: a button inside the `<th>`, `aria-sort` on
  the sorted column only, decorative direction icon, first click
  sorts ascending, repeat toggles. Sorting moves existing rows;
  the row animation uses motion `layout` (gallery only so far,
  verify on real data in phase-4). One `role="status"` line
  announces "Sorted by X, ascending, N rows". Note: the gallery
  currently sorts descending on a new column and puts
  `aria-sort` on the button; phase-4 fixes the gallery to match
  this copy (ascending first, `aria-sort` on the `<th>`).
- Filter chips where the spec names them. A chip is a Button
  with `aria-pressed`; clearing all filters is a text button,
  "Clear filters".
- "Showing N of M" under the table, left aligned, caption size.
  Pagination past one page: numbered pages plus Prev/Next, never
  an infinite scroll on a results table.
- At 375px: horizontal scroll inside a keyboard-scrollable
  region with a sticky first column (task or revision name).
  Column floors keep cells legible: task 200px, verdict 96px,
  interval 160px, cost 96px, time 96px, actions 120px. The
  task name never wraps mid-word; it truncates with ellipsis
  and a tooltip carries the full name.
- Row click opens the row detail (run detail, attempt detail,
  revision detail). The row is a real link or button, focusable,
  with a visible focus ring. Expanding a row in place (attempt
  detail inside run detail) slides open in 300ms instead of
  navigating.

### 3.2 Banners

Three banner kinds, all full-width, hairline border, 10px
radius, 12px padding, icon plus one sentence plus an optional
action on the right:

- Info (neutral, zinc): worker waking, queue position, demo run
  provenance note.
- Warning (capped tint `#451A03` background, `#FCD34D` text):
  a cap fired, a cap is about to fire, a cap set below current
  usage.
- Error (fail tint `#450A0A` background, `#FCA5A5` text): run
  failed, leak check failed, save failed, worker unreachable.

A banner never appears for a normal state. A null result is not
a banner: it is a first-class verdict state with its interval
shown, never styled as an error.

### 3.3 Skeletons and loading

- A page loading its first data shows skeleton blocks shaped
  like the content (table rows, metric cards, strip nodes), never
  a spinner alone. Skeletons use the shadcn Skeleton component.
- A running run polls at 5s. New attempts appear staggered,
  40ms apart. The progress bar fills; the running dot pulses
  next to the word "running". The pass rate counts up with
  NumberTicker when the run finishes, never while it runs.
- A button that triggers a server action shows its loading state
  (spinner plus the label kept, never a label swap to a
  different verb) and is disabled until the action resolves.
- Reduced motion: numbers appear whole, rows appear at once, no
  pulse, no drift.

### 3.4 Empty states

Every list has a designed empty state, not a blank page:

- Title (H3), one sentence saying why it is empty, one primary
  action. The empty state uses the Card component with a hairline
  border, centered text, 48px padding.
- Dashboard with zero runs: "No runs yet" plus "Run the
  baseline" (section 5).
- Playbook with baseline only: "Only the baseline playbook"
  plus "Start iteration 1" (section 7).
- Run detail before the first attempt lands: skeleton plus live
  progress, not an empty state (section 6).
- Run table with zero attempts after a failed enqueue: error
  banner plus "Retry run" (section 6).
- Held-out not run yet: the held-out row shows "Not run yet"
  with the reason ("runs once, on the final promoted revision"),
  never a zero.
- Settings with no usage today: "No spend today yet" under
  each meter (section 8).

### 3.5 Error states

- A failed run shows a red banner with the failure reason and a
  retry action (section 6). Attempts graded so far are kept and
  shown; nothing is hidden because the run failed.
- A failed save (settings) shows an error banner and leaves the
  values unchanged. The form keeps the user's edits.
- A failed page load (API error) shows the error page pattern
  (section 12): what failed, one sentence, a retry button, and a
  link home. No stack trace, no raw error object.
- A 404 shows the not-found page (section 12).
- Worker unreachable (dashboard poll fails twice in a row):
  an info banner, "Worker unreachable, retrying", with the last
  known data still shown. The third failure keeps the banner and
  stops polling until the user retries.

### 3.6 Dialogs

- Info dialogs (Dialog): revision compare picker, run link
  share, confirm retry. Light-dismiss allowed (click outside,
  Esc). Focus returns to the invoker on close.
- Destructive dialogs (AlertDialog): account delete only in
  v1 (section 13). No light-dismiss while the typed
  confirmation is dirty. Focus starts on the safe action
  (Cancel). The destructive button is the fail tint, never the
  primary action color.
- Dialog titles are H2 size (20px, 600). One heading level per
  dialog. Body text is 15px. Buttons sit in a right-aligned row
  with 12px gap. Button order is fixed from the moment the
  dialog opens, so no control moves under the pointer: Cancel
  first, the destructive button last (rightmost). The space for
  the discard-guard message is reserved with visibility, not
  display, so showing it moves nothing.

### 3.7 Verdict language

Four first-class verdict states, with their own styling,
everywhere they appear (badge, strip node, table cell, run
header):

- kept: pass tint, Check icon, word "kept".
- dropped: fail tint, X icon, word "dropped", reason shown
  first, not buried.
- capped: capped tint, TriangleAlert icon, word "capped", the
  cap that fired named next to it.
- null result: neutral tint, Minus icon, words "null result",
  interval shown, never styled as an error.

A run status is separate from a revision verdict: queued,
running, done, failed, capped (PLAN 0.3). A run that capped
shows the capped badge plus `halt_reason` naming the cap.
A run that failed shows the fail badge plus the failure reason.

## 4. Landing `/` (public)

Order top to bottom. The landing is the one page with
atmosphere: BackgroundBeams behind the hero only, monochrome
zinc, quiet by design. Everything below the hero is numbers.

### 4.1 Hero

- Eyebrow: "Loop Lab" plus the one-line hypothesis: "Run an
  agent, grade it, rewrite its playbook from the failures, and
  prove the next run is better."
- Display line (40px desktop, 32px mobile, 600): the verdict
  line. When a promoted revision exists: "The loop beat noise"
  (pass tint on the words "beat noise" only, rest zinc) or "No
  improvement found" (zinc, never red: a null result is not a
  failure). Before any run has completed, the honest
  placeholder: "The loop has not completed a run yet", set in
  the same Display style so the page does not reflow when the
  first run lands.
- Subline (15px, text-secondary, one sentence): the promoted
  train/val gain with the measured noise next to it, and the
  run cost. Example shape: "Playbook v3 gained 4 tasks on val
  (noise plus or minus 2), at $0.42 per replay." Before any run:
  "Three baselines, two iterations, one held-out run. Every
  number below comes from a real run, with its interval next
  to it."
- Headline table (one compact table, Card, no chart): the demo
  revision's three runs, one per split, with intervals. Columns:
  Split, Tasks, Passed, Pass rate (IntervalBar). Rows: train,
  val, test. A run is one revision replayed on one split (PLAN
  0.5), so the landing aggregates three runs of the same demo
  revision: train (25 tasks), val (25), test (10). The test row
  is labeled "directional, n=10" and sits below the train/val
  rows as confirmation, never as the lead. Before the demo run
  exists, the table is replaced by the honest placeholder:
  "The demo run has not completed yet", plus one sentence on
  what it will show. Never fake numbers.
- One primary CTA: "View the demo run" (Button, primary). It
  scrolls to the demo run section. No sign-up CTA exists: sign
  up is closed in v1.

### 4.2 How the loop works

Five steps in a row (desktop) or stacked (mobile), each one
sentence, numbered 1 to 5, no icons: Run, Grade, Reflect,
Curate, Replay. Each step is a Card with an H3 title and one
sentence. No step links anywhere.

### 4.3 The method

H2 "The method", then four short blocks in two columns
(desktop), one column (mobile):

- Split: "60 tasks, 25 train, 25 val, 10 test. The test set
  runs once, at the end, on the final promoted revision."
- Noise: "The baseline runs three times first. A revision is
  kept only if its paired gain on val beats the measured spread
  or one task, whichever is larger."
- Promotion: "Pass rate, time, and cost count equally. A
  revision that gains on val but costs more than its band is
  dropped."
- Leak check: "Test files carry canary strings. After every
  revision, the playbook and prompts are grepped for them. A
  hit blocks the revision."

Each block is 2 to 3 sentences, plain text, no jargon wall. A
link "Full method" goes to `/docs`.

### 4.4 The demo run (embedded)

H2 "A real run". The public demo run embedded in full: the demo
revision's three runs (train, val, test), same components as run
detail (section 6) but read-only and without the signed-in
actions. The landing aggregates runs; run detail shows one run.

- Run header: run id (mono, short hash), playbook version,
  task set version, model and temperature, seed, status badge,
  cost and time as metrics with NumberTicker.
- Interval bars per split (train/val/test) with counts: one
  IntervalBar per run of the demo revision.
- Full per-task table: one combined table for the demo
  revision's three runs, 60 rows, paginated, with a Split
  column (train/val/test) so a stranger can verify the headline
  number from the table alone. Columns: Task, Split, Verdict
  badge (pass/fail), failing test names where failed, tokens,
  time. Sortable by task, verdict, tokens, time. Density switch.
  Pagination past one page.
- Provenance line under the table (caption): task set version
  and content hash (mono, truncated), playbook revision hash
  (mono, truncated), model and exact version, temperature, seed.
- Contamination note under the demo run (info banner): "The
  task set is a public benchmark subset. The model may have
  seen these tasks, so these numbers demo the loop machinery,
  not a claim about general ability."
- Share link: a "Copy link" button (Copy icon) copies the run
  URL. Toast confirms "Link copied". Fires `run_link_copied`.
- States: demo run not yet live shows the honest placeholder
  (section 4.1). A capped demo run shows the capped banner with
  the cap that fired. A failed demo run shows the error banner
  with the reason; the graded attempts stay visible.

### 4.5 Failure cases

H2 "Where the loop did not help". A plain list of the dropped
revisions with their reasons, one line each, linked to the
revision detail when signed in (public visitors see the reason
text, no link: revision detail is signed in only). If no
revision has been dropped yet, this section reads: "Nothing
dropped yet. The first dropped revision will be listed here
with its reason." Dropped revisions stay visible; hiding them
would hide the loop's work.

### 4.6 Closing CTA

One centered line: "The numbers above are the whole pitch."
plus the "View the demo run" button again (scrolls up). No
email capture, no sign-up form.

## 5. Dashboard `/dashboard` (signed in)

Header per section 2.3. Primary action: "Run baseline" when no
runs exist, otherwise "New run" (Select for split: train/val,
then the run enqueues). The dashboard polls at 5s while a run
is running, and stops polling when none is running.

Order top to bottom:

### 5.1 Revision strip

The `RevisionStrip` component (`src/components/revision-strip.
jsx`), full width, as built in phase-2: node per revision with
version (mono), verdict word and icon, paired gain on val with
the noise band, cost and time against their caps, drop reason
on dropped nodes. Baseline node first, no gain line. Cost
renders against its dollar cap; time renders against the
measured baseline band (the band upper bound is the `timeCap`
prop, for example "4m 10s"). There is no 5-minute run time cap:
5 minutes is the per-attempt cap (PLAN 0.3), and the gallery
strip demo data showing "5m" is a placeholder phase-4 replaces
with the real band. Nodes are
`min-w-56`, the strip scrolls horizontally with a right-edge
fade as the cue. On the dashboard, clicking a node navigates to
the revision detail (`/playbook/[version]`); there is no local
selected state on this page. On the playbook page, clicking a
node selects it (aria-pressed) and syncs the revisions list
below. Unknown verdicts fall back
to null, never a crash.

Decision (resolves DESIGN.md section 8 finding 1): the strip
is the dashboard's organizing element. The chart below it plots
the same revisions. The runs list sits below the chart, grouped
by revision.

### 5.2 Chart

The shadcn Chart component (Recharts 3), one chart, Card:

- X axis: revision version (v0 baseline, v1, v2, ...).
- Y axis: pass rate 0 to 100, with the Wilson interval shown as
  a band around the line, not as a second series.
- Line: pass rate per revision on val (`--chart-1`, green).
- Second line: train pass rate (`--chart-2`, zinc) for
  comparison. No other colors exist; a fourth series is a design
  change, not a code tweak.
- Cost is not on this chart. Cost lives on the strip nodes and
  the run table. One chart, one job.
- Note: this chart differs from the gallery demo chart, which
  plots val plus cost on a right axis with no train series and
  no interval band. The gallery chart demos the Chart component;
  it is not the product chart. Phase-4 builds the chart as
  specced here.
- Tooltip: revision version, val rate with interval text,
  train rate with interval text, cost, time.
- At 375px the x-axis shows every other label so labels never
  collide (phase-2 open item, resolved here: reduce tick count
  on small screens).
- Empty state: before the first run, the chart card shows "No
  runs yet" with the baseline CTA (section 3.4), not an empty
  chart.

### 5.3 Runs list, grouped by revision

One Card per revision group, newest revision first. Each group:

- Group header: revision version (mono), verdict badge, paired
  gain with noise, "N runs" count, and a "Show all" expansion
  when the group has more than 3 runs. Default: the latest run
  per revision is shown; older runs hide behind "Show all".
  (This is the phase-2 finding 1 decision: the list collapses
  to the latest run per revision, with expansion.)
- Run rows (Table): Run id (mono, short), Split, Status badge,
  Pass rate (IntervalBar), Cost ($0.21, two decimals),
  Time (3m 32s), Started (relative, "2h ago", with the full
  timestamp in a tooltip). Row click opens `/runs/[id]`.
- Running runs show the progress bar filling and the pulsing
  "running" dot, and sort to the top of their group.
- Capped runs show the capped badge and the cap name in the
  status cell. Failed runs show the fail badge and the reason
  in the status cell, truncated with a tooltip.
- Filter chips above the list: All, Running, Done, Failed,
  Capped. One chip active at a time. "Showing N of M" below.
- Zero runs: the whole section is the empty state (section
  3.4) with "Run the baseline".

### 5.4 Caps meter

A Card at the bottom of the dashboard, H3 "Today's budget":

- Three meters (Progress): dollars today ("$1.24 of $5.00"),
  iterations today ("1 of 3"), runs today ("2 of 12", quota
  from the phase-3 config value, displayed in Settings).
  Each meter shows used of allowed,
  counts up with NumberTicker on load.
- A warning banner appears inside the card when any meter is
  at 80% or above: "Daily spend is at 80%. The next run may
  cap." No banner below 80%.
- Link "Change caps" goes to `/settings`.

## 6. Run detail `/runs/[id]`

Header per section 2.3. H1 is the run id (mono, short hash,
for example "r-014"). Eyebrow: "Run". The header sentence
names the playbook version, task set version, and split.

### 6.1 Run summary card

A Card with four metrics in a row (desktop) or two by two
(mobile), each a Metric style number with NumberTicker:

- Pass rate: IntervalBar, full width of its cell, with the
  count text ("18/25, 52% to 86%").
- Cost: "$0.21" (two decimals), caption "of $0.25 cap".
- Time: "3m 32s", caption "of 4m 10s baseline band" (the
  measured baseline band upper bound from the run record).
- Tokens: "12.4k" compact, caption "across 25 attempts" (10
  for a test run).

Under the metrics, one provenance line (caption, mono where it
is a hash): task set version and content hash, playbook
revision hash, model and exact version, temperature, seed,
started and finished timestamps. The model string comes from
the run record, never hardcoded: a model swap is a config
change in phase-3, not a UI change. This matters because the
phase-0 model pin (gpt-5-mini) retires Dec 11, 2026; phase-3
pins the replacement and the UI shows whatever the record says.
A run is one revision replayed on one split (PLAN 0.5): 25
tasks for a train or val run, 10 for a test run.

Status line: the run status badge (queued, running, done,
failed, capped) plus, for capped runs, the cap that fired
(`halt_reason`, for example "daily dollar cap"); for failed
runs, the failure reason and a "Retry run" button.

### 6.2 Progress (while running)

While the run is running: a progress bar (attempts done of
total), the running dot pulsing next to "running", the queue
position when queued ("Queued, position 2"), and the "waking
the worker" state on the first slow poll ("Waking the worker,
about a minute on the free tier"). Polls at 5s. Attempts appear
staggered as they land.

### 6.3 Attempts table

Table, sortable by task, verdict, tokens, time. Columns: Task
(sticky first column), Verdict (badge), Failing tests
(mono, truncated, tooltip carries the full names), Steps,
Tokens, Time. No Split column: a run has one split. Row click expands the attempt in place (300ms
slide open) instead of navigating.

Expanded attempt (attempt detail, inline):

- Task title and prompt excerpt (first 3 lines, "Show full
  prompt" expands the rest; the full prompt is long and the
  excerpt keeps the table scannable).
- Failing test names (mono, full list) plus the assertion
  excerpt.
- First-wrong step (one line, from `first_wrong_step`).
- Step count, tokens, time (caption row).
- Tool calls in order: a numbered list of the three allowed
  tools only (read file, write file, run tests), each with its
  arguments truncated to one line. A call outside this list is
  a grading error and renders as a red row labeled "not an
  allowed tool". No full log is inlined; the transcript lives
  in storage and is referenced by id (mono, truncated) with a
  note: "Full transcript stored, secrets redacted at write
  time."
- Grade reason (`grade_reason`): the grader's one-line reason,
  shown in body text under the verdict badge.
- Edge states: attempt still running (skeleton plus live
  progress in the expanded row); attempt timed out (5-minute
  cap, labeled "timeout", never as a hang); attempt stopped at
  the step cap (10 steps, labeled "step limit") or the token
  cap (8,000 tokens, labeled "token limit"); transcript
  redacted (secret values replaced at write time, noted on the
  page: "Some values redacted"). All three terminal labels map
  to `status: error` with the label in `grade_reason` (section
  16).

### 6.4 Run actions

Row of buttons under the table, left aligned:

- "Copy link" (Copy icon): copies the run URL, toast confirms,
  fires `run_link_copied`. Public runs can be shared; private
  runs copy the same URL, which redirects signed-out visitors
  to login.
- "Export JSON" and "Export CSV": download the run with its
  attempts (section 13). Disabled while the run is running.
- "Replay this revision" (signed in): enqueues a replay of the
  same playbook revision on the same split. Fires
  `run_replayed`. Disabled while a run is running or when the
  daily run quota is reached, with the reason in a tooltip.
- No delete button. Run deletion is OUT in v1 (PLAN 0.1).

### 6.5 Failure and capped states

- Run failed: red banner at the top of the page with the
  failure reason and "Retry run". Attempts graded so far stay
  visible in the table.
- Run capped mid-run: amber banner naming the cap that fired
  ("Daily dollar cap reached at $5.00"), attempts so far kept,
  interval bar computed on graded tasks only, with the text
  "18 of 25 tasks graded before the cap".
- Worker asleep on first poll: the "waking the worker" state
  (section 6.2), not an error.
- Run queued: neutral badge plus "Queued, position N in the
  queue".

## 7. Playbook `/playbook` and revision detail `/playbook/[version]`

### 7.1 Playbook page

Header per section 2.3. H1 "Playbook". Primary action: "Start
iteration 1" (when only the baseline exists) or "Start next
iteration" (when revisions exist). The action opens the
iteration flow: reflect, curate, replay, in that order, each
step visible as a status line while it runs. Starting an
iteration enqueues a run; the page polls the run status the
same way the dashboard does.

Order top to bottom:

- Current playbook card: the current (promoted) playbook
  version (mono), its content hash (mono, truncated), the
  revision it came from, and the first 8 lines of the playbook
  text in a mono block with a "Show full playbook" expansion.
  The playbook text is read-only: hand-editing is OUT in v1.
- Revision strip (same component as the dashboard, section
  5.1), full width, selected node synced to the revision list
  below.
- Revisions list: one Card per revision, newest first. Each
  card: version (mono), verdict badge, paired gain on val with
  noise, time and cost against their bands, leak check result
  (ShieldAlert icon, "leak check passed" or "leak check
  failed", with the canary string named on failure), drop
  reason first when dropped, "View diff" button opening
  `/playbook/[version]`.
- Dropped revisions stay in the list with their reason. A
  revision blocked by a failed leak check shows the red banner
  inside its card, "Revision never promoted", with the canary
  string named.
- Baseline only: the revisions list is replaced by the empty
  state (section 3.4) with "Start iteration 1".
- Compare: two revision cards can be selected (a Button on
  each card with `aria-pressed`, max two selected; there is no
  Checkbox component in the phase-2 system, so the filter-chip
  pattern is reused) and compared with a "Compare" button.
  Compare opens a Dialog showing the two revisions side by
  side: gain, noise, cost, time, verdict, and the diff of the
  deltas. Fires `revision_compared` with `revision_a` and
  `revision_b`. This moves the compare trigger from the
  revision strip (DESIGN.md section 5) to the playbook cards;
  the built strip has no compare affordance, and the move is
  recorded in the DESIGN.md design-copy amendments.

### 7.2 Revision detail `/playbook/[version]`

Header: eyebrow "Revision", H1 the version (mono, for example
"v3"). Verdict badge next to the H1.

Sections, in order:

- Verdict card: kept or dropped with the reason first, paired
  gain on val with the measured noise next to it, time and
  cost against their bands, leak check result with the canary
  string on failure, null result shown as a valid outcome with
  its interval when the kept count is zero.
- Playbook diff: the delta the Curator added, one delta at a
  time, in a new `src/components/diff-viewer.jsx` built in
  phase-4. There is no diff component in the phase-2 system and
  no diff viewer to port from project 5 (its diff display was
  the Astryx CodeBlock, which this project dropped with Astryx).
  The viewer is plain: added lines green, removed lines red,
  context lines zinc, mono, line numbers. The diff shows the
  delta text only, never a full playbook rewrite. Fires
  `playbook_diff_opened` on mount.
- Based on: the run that produced this revision (link to
  `/runs/[id]`), the failure cluster it came from, and the
  lesson text from the reflection (one paragraph, plain text).
- Replay: "Replay this revision" button (same as section 6.4),
  fires `run_replayed`.
- A dropped revision shows its reason in the verdict card
  first, then the diff, then the based-on run. Nothing about a
  dropped revision is hidden.

## 8. Settings `/settings` (signed in)

Header per section 2.3. H1 "Settings". Two sections, in order.
No tabs: two sections on one page, with H2 headings. (Tabs
would be the wrong pattern for a two-section settings page:
tabs are for peer views, not for a short form.)

### 8.1 Caps

H2 "Caps". Body sentence: "Caps apply to the next run, never
to a running one."

Four number inputs in a form, each with a label above, a hint
above the input (so autocomplete and mobile keyboards never
cover it), and a unit in the hint:

- Dollars per iteration (default 1.00, hint "Max LLM spend for
  one loop iteration, in dollars"). An iteration is reflect
  plus curate plus a train/val replay, so the default covers
  one replay at the $0.50 target plus the reflector and curator
  calls.
- Dollars per run (default 0.25, hint "Max LLM spend for one
  replay of one split"). The PLAN 0.3 target is $0.50 per
  50-task train/val replay, so one 25-task run caps at half
  that.
- Dollars per day (default 5.00, hint "Max LLM spend per day,
  across all runs").
- Iterations per day (default 3, hint "Max loop iterations per
  day").

Token caps are not editable here: they are phase-3 config
values, shown read-only with their usage in section 8.2. The
brief lists per-iteration and per-day token caps under
Settings, and the read-only meters satisfy that: the dollar
caps are the control the user changes, the token caps are the
ceiling phase-3 sets from the 8,000-token per-attempt cap.

Validation: each input requires a positive number; dollars
allow two decimals; iterations is a whole number from 1 to 10.
Errors appear after interaction only (section 3), name the fix
("Enter a number above 0"), and disable Save until fixed.
Save is a primary Button, "Save caps". On save success, a toast
confirms and the usage meters below refresh. On save failure,
an error banner appears and the values stay as the user typed
them.

Edge states: a cap set below current usage today shows a
warning banner inside the section: "This cap is below what
you have already used today ($1.24). It applies from tomorrow."
The save still succeeds; the warning is the point.

### 8.2 Usage today

H2 "Usage today". Three meters (same Progress component as the
dashboard caps card, section 5.4): dollars today, iterations
today, runs today. Each meter shows used of allowed and counts
up on load. With no usage today, each meter reads "No spend
today yet" (or "No runs today yet") instead of a zero bar.

Under the meters, three read-only token lines (caption size):
tokens per iteration, per run, and per day, each "used of
allowed" from the phase-3 config values, with the same usage
meters. Token caps are config, not settings fields (section
8.1).

Under the meters, one caption line: "Daily run quota is 12.
The quota must stay at 12 or higher so the 11-run MVP day
(3 baselines times train/val, 2 iterations times train/val,
1 held-out run) fits, with one run of slack." The quota is
shown, not edited here: it is a config value in phase-3, and
changing it is a code change in v1, not a settings field.
(If phase-3 makes it editable, it joins the caps form with the
same validation and the same "12 or higher" rule.)

### 8.3 Account

H2 "Account". One line: the signed-in email (text, not an
input). Two actions:

- "Export my data" (Button, secondary): downloads a JSON file
  with the profile, runs, attempts, reflections, and budgets
  (section 13).
- "Delete account" (Button, destructive, fail tint): opens the
  typed-DELETE dialog (section 13.1). The button is the only
  destructive control on the page, and it sits alone at the
  bottom with 24px of space above it.

## 9. Login `/login` (public)

Centered Card, 400px max width, top margin 96px desktop,
48px mobile. No top bar nav beyond the wordmark (the public
shell without its links: a login page does not need navigation
away from itself).

- H1 "Sign in" (28px, 600). One sentence: "Loop Lab has one
  account. Sign in with a magic link."
- Email input: label "Email", `type="email"`, `required`,
  `autocomplete="email"`, hint above the input ("Format:
  you@example.com"). Error text after interaction only:
  "Enter an email address in the format you@example.com."
- Submit Button, primary, full width, "Send magic link".
  Loading state keeps the label and shows a spinner.
- Sent state: the form is replaced by "Check your email"
  (H2 size), one sentence ("A sign-in link was sent to
  [email]. It expires in 1 hour."), and a "Send again"
  text button (rate-limited: disabled for 60s with a countdown
  in the label). The 1-hour expiry is the Supabase default;
  phase-3 sets it explicitly in the Supabase Auth settings so
  the copy and the config agree.
- Error state: an error banner above the form ("Could not send
  the link. Check the address and try again."), values kept.
- Expired or invalid link: landing on `/login` with
  `?error=expired` shows the banner "That sign-in link expired.
  Send a new one." and the form below it, email prefilled when
  known.
- No password field, no sign-up link, no social login. No
  "remember me": the session is the Supabase session.
- After sign-in, redirect to the `next` param when present and
  safe (same origin, starts with `/`), otherwise `/dashboard`.

## 10. Docs `/docs` (public)

Static page, public shell, H1 "How Loop Lab works". Five
sections, each H2 plus short paragraphs. No interactive
components except links. This page is the method reference the
landing links to.

1. The loop: run, grade, reflect, curate, replay, one paragraph
   each, same five sentences as the landing.
2. The task set: 60 HumanEval-style function tasks, split
   25/25/10, versioned by content hash. How a task enters the
   set (reference solution passes, empty solution fails,
   second-solution sample check). The floor: the set ships at
   50 tasks minimum; below that, val shrinks first, test stays
   at 10.
3. The promotion rule: paired gain on val beats max(measured
   spread, one task); time and cost inside the baseline bands
   (10% tolerance or measured spread, whichever is wider). All
   three metrics equal. Decided on val only.
4. The leak check: canary strings in test files, grepped after
   every revision; the test split lives in a store the loop
   code cannot read; the Reflector and Curator see train/val
   failures only.
5. Reproduce a number: the five things a stranger needs (task
   set version and hash, playbook revision hash, model and
   exact version, temperature, seed), where each one is shown
   on run detail, and the honest limits (public benchmark
   subset, possible contamination, held-out n=10 is
   directional).

## 11. Terms `/terms` and Privacy `/privacy` (public)

Static pages, public shell, written in phase-6 against the
real data inventory. This blueprint specs their sections so
phase-6 writes real content, not placeholders.

Terms sections: what the service is (a portfolio demo, free,
no warranty), acceptable use (no attempts to break the sandbox
or exfiltrate the test set), accounts (one account, magic link,
no sign-up), data (what is stored: runs, attempts, transcripts
with secrets redacted), availability (free tiers, no uptime
promise), changes (terms change with a changelog entry).

Privacy sections: what is collected (email, run records,
attempt transcripts, product events as aggregates only),
what is not collected (no transcript content in analytics,
no per-user LLM keys in v1), where it lives (Supabase,
Vercel, Render, E2B), retention (runs kept until account
delete; transcripts in the Storage bucket, referenced not
inlined), export and delete (export from Settings, delete
removes the profile and owned runs, section 13), contact
(Abdullah's email from the repo).

Both pages carry a "Last updated" date line and a plain-text
reading level: short sentences, no legal filler where plain
words do the job.

## 12. Not-found and error pages

### 12.1 404 (`/404` via `not-found.jsx`)

- H1 "Page not found" (28px, 600). One sentence: "This page
  does not exist."
- Two buttons: "Go to the dashboard" (primary, signed in) or
  "Go to the landing page" (primary, signed out), plus "View
  the docs" (secondary).
- No search box in v1. No sitemap list.
- A signed-out visitor hitting a private run id sees the login
  redirect (section 1), not the 404. The 404 is for routes
  that do not exist and for ids that do not exist while signed
  in.

### 12.2 Error page (`error.jsx`)

- H1 "Something went wrong" (28px, 600). One sentence: "The
  page failed to load. Your runs are safe; this is a page
  error, not a data error."
- "Try again" button (primary) resets the boundary. "Go to
  the dashboard" (secondary).
- No stack trace, no raw error object, no error id in v1 (an
  error id is a post-launch item if server logs need
  correlating).

## 13. Long tail: export, deletion, audit

### 13.1 Account delete (the only destructive flow in v1)

Trigger: "Delete account" on `/settings` (section 8.3).

Dialog (AlertDialog, destructive):

- Title: "Delete your account?" H2 size.
- Body, in order: what is removed ("Your profile, all runs,
  attempts, reflections, budgets, and product events."), what
  goes offline ("The public demo run goes offline with it.
  The landing page will show the honest placeholder until a
  new demo run completes."), what is kept ("Nothing. Deletion
  is permanent. Export your data first if you want a copy."),
  and the typed confirmation instruction ("Type DELETE to
  confirm.").
- Typed input: a plain Input, label "Type DELETE to confirm",
  placeholder "DELETE". The Delete button stays disabled
  until the input reads exactly DELETE (case sensitive).
  The input validates after interaction; a wrong value shows
  "Type DELETE exactly, in capitals."
- Focus starts on Cancel (the safe action). Esc with a dirty
  input does not close the dialog: it shows the discard guard
  ("You typed DELETE. Discard it?") with "Keep typing" and
  "Discard" buttons. Esc with a clean input closes.
- Delete button label: "Delete account". Loading state keeps
  the label with a spinner. On success, the session ends and
  the visitor lands on `/` with a toast: "Account deleted."
  On failure, an error banner inside the dialog: "Delete
  failed. Nothing was removed. Try again." The dialog stays
  open.
- Cascade (server side, phase-3): profile row, auth user,
  runs, attempts, reflections, budgets, events for that user,
  and transcript files in the `transcripts` bucket for those
  runs. One transaction where the database allows it; the
  bucket delete runs after the rows commit, and a failure
  there is logged and retried, never silently dropped.
- Audit behavior: there is no audit table in v1. The audit
  trail is the structured server log: one line per account
  delete with the user id, timestamp, and counts of rows
  removed, no email and no content. The log line is written
  before the rows are removed, so a crash mid-delete still
  leaves a record.

### 13.2 What has no delete in v1

- Run deletion is OUT (PLAN 0.1). Runs are the record. A run
  can be exported, not deleted. There is no delete button on
  run detail and no delete route in phase-3.
- Playbook revisions are immutable. There is no edit, delete,
  or revert control on the playbook page. A hand edit is OUT
  in v1; revisions come only from the Curator.
- There is no GitHub App, no browser extension, no SDK, and no
  installed integration in v1. There is no uninstall surface
  to spec. If an integration lands post-launch, its uninstall
  flow gets a blueprint entry before it is built.

### 13.3 Export

- Run export (run detail, section 6.4): JSON and CSV. JSON
  carries the run record plus attempts (task, verdict, failing
  tests, grade reason, steps, tokens, time) plus the provenance
  block (task set version and hash, playbook hash, model,
  temperature, seed). CSV carries one row per attempt with the
  same fields, plus a header row naming the run id and
  provenance. Filenames: `loop-lab-run-r-014.json`,
  `loop-lab-run-r-014.csv`.
- Account export (settings, section 8.3): one JSON file with
  the profile, all runs, attempts, reflections, and budgets.
  Filename: `loop-lab-export-YYYY-MM-DD.json`.
- Export is a download, not an email. It works without a
  running worker. It never includes transcript bodies: the
  export lists transcript references only. Secrets stay
  redacted the same way they are on the page.

## 14. Analytics event map (PostHog, from PLAN 0.5)

Eight events, fired from the components named here. Object
plus verb, detail in properties only, aggregates only, no
transcript content in event properties. The shim is a thin
`capture()` call; without a PostHog key it is a no-op, and
events still land in the `events` table.

| Event | Fired from | Properties |
|---|---|---|
| `run_viewed` | run detail mount (`/runs/[id]`, public or signed in) | `run_id`, `is_public` |
| `run_replayed` | "Replay this revision" on run detail and revision detail | `run_id`, `revision`, `split` |
| `playbook_diff_opened` | revision detail mount | `revision` |
| `revision_compared` | "Compare" on the playbook page | `revision_a`, `revision_b` |
| `heldout_compared` | the held-out row on the landing demo run ("Compare with train/val" button) | `run_id` |
| `run_link_copied` | "Copy link" on run detail or the landing demo run | `run_id` |
| `run_created` | run enqueue succeeds (dashboard "New run", "Run baseline", iteration start) | `split`, `revision` |
| `iteration_completed` | reflect plus curate plus replay finishes | `revision`, `verdict` |

Activation is a visitor opening a completed run and comparing
two revisions, not signing up. The held-out compare action:
on the landing demo run, the test row of the headline table
carries a "Compare with train/val" text button
that opens a small Dialog with the three intervals side by
side (train, val, test) and fires `heldout_compared`. Run
detail has no such button: a run covers one split, so there is
nothing to compare it against on that page. Without
that button there would be no honest way to fire the event.

## 15. Responsive, accessibility, and motion checklist

Phase-4 builds against this list; phase-5 verifies it with
screenshots at 375/768/1440.

- 375px: tables scroll horizontally with a sticky first
  column; the strip scrolls with its edge fade; the chart
  shows every other x label; the hero Display drops to 32px;
  the metrics row is two by two; the login card has 48px top
  margin; no horizontal overflow anywhere.
- 768px: the how-it-works steps stack in two columns; the
  method blocks stack one column; the dashboard caps card
  sits below the runs list, full width.
- 1440px: content caps at 1120px; the runs list collapses to
  the latest run per revision with "Show all"; the strip plus
  chart plus runs list fit without crowding because the runs
  list is collapsed by default.
- Touch: primary actions, nav links, and strip nodes are 44px
  or larger through the theme's hit band. Small controls (the
  density switch, filter chips, sort buttons) are exempt: they
  keep a minimum 24px target with a visible focus ring, the
  same rule the built phase-2 gallery uses with its `size="xs"`
  buttons. The 44px rule applies to what a visitor taps to act,
  not to every control on a dense table.
- Keyboard: every action reachable by Tab in visual order;
  focus ring visible on all interactive elements; tables
  scrollable by keyboard (`tabindex="0"` region); dialogs
  trap focus and return it to the invoker; Esc closes info
  dialogs and the dirty-form guard covers the destructive one.
- Screen reader: tables have captions as accessible names;
  sortable headers carry `aria-sort` on the sorted column only;
  sort announcements go through one `role="status"` element;
  the strip is an `<ol>` with `aria-pressed` on selected nodes;
  banners use `role="status"` (info, warning) or
  `role="alert"` (error); the running dot is always paired
  with the word "running"; verdicts are words, never color
  alone.
- Contrast: measured in phase-2 against `#09090B` and
  `#101013` (DESIGN.md 2.1). Faint `#71717A` stays restricted
  to large text (24px and up, or 19px bold and up) and
  non-text marks. Small text never uses faint.
- Reduced motion: `prefers-reduced-motion: reduce` turns off
  NumberTicker counting, row stagger, the running pulse, and
  the hero drift. Numbers appear whole. A live reduced-motion
  browser pass is still open (phase-5).
- Performance: dashboard first paint under 2s on a cold
  Vercel hit, interactive under 3s. Run pages poll at 5s, no
  faster. No page ships a chart library beyond Recharts 3 via
  the shadcn chart wrapper.

## 16. Data shapes the frontend needs (phase-3 contract)

Phase-3 serves these shapes. The field names here are the
contract; phase-3 may add fields but must not rename these.

- Run: `id`, `playbook_id`, `task_set_id`, `split` (train, val,
  or test),
  `status` (queued/running/done/failed/capped), `halt_reason`,
  `is_public`, `model`, `model_version`, `temperature`, `seed`,
  `pass_rate`, `wilson_low`, `wilson_high`, `started_at`,
  `finished_at`, `tokens_used`, `cost_usd`, `duration_s`.
  A run is one revision replayed on one split. The landing
  aggregates three runs of one revision; run detail shows one.
  `wilson_low` and `wilson_high` arrive from the server, and
  `IntervalBar` renders them: phase-4 adds optional `low` and
  `high` props to the built component (it currently computes
  the interval client-side from counts), and when the props are
  present the server values win. The server is the source of
  truth for the interval.
- Attempt: `id`, `run_id`, `task_id`, `task_title`,
  `status` (running/pass/fail/error), `failing_tests`,
  `failure_excerpt`, `grade_reason`, `first_wrong_step`,
  `steps`, `tokens_used`, `duration_s`, `transcript_ref`.
  No `split` on an attempt: it inherits its run's split.
  Terminal labels map to `status: error` with the label in
  `grade_reason`: "timeout (5-minute cap)", "step limit
  (10 steps)", "token limit (8,000 tokens)".
- Revision: `version` (its playbook's version: revisions have
  no version field of their own in PLAN 0.3, so the route, the
  strip node, and the card all key off the playbook version),
  `playbook_id`, `delta_text`,
  `based_on_run_id`, `status` (kept/dropped), `drop_reason`,
  `noise_at_decision`, `gain`, `intervals`, `leak_check_passed`,
  `canary_hit`, `run_config` (model, version, temperature, seed,
  prompt hashes, tool versions, plus the fallback model pin
  from PLAN 0.4 risk 11).
- Playbook: `version`, `full_text`, `content_hash`,
  `parent_id`, `created_at`.
- Budgets: `scope` (iteration/run/day), `token_cap`,
  `usd_cap`, `used_tokens`, `used_usd`, `window_start`.
- Profile: `id`, `email`, `daily_run_quota`.

Endpoints phase-4 needs, one line each (phase-3 owns the
routes): list runs grouped by revision; get run with attempts;
enqueue run; replay revision; retry run (`POST
/api/runs/[id]/retry`, for the "Retry run" button); list
revisions; list public revision summaries (for the landing
hero verdict and failure cases, section 4); get revision with
diff; get current playbook; start iteration (reflect, curate,
replay as one job with step status); get caps and usage; save
caps; export run (JSON, CSV); export account; delete account;
magic-link send and callback; `GET /api/health` (UptimeRobot
monitors it, PLAN 0.5). Auth: Supabase magic link,
signed-in gate in `src/proxy.js` (same pattern as project 5:
the proxy file must live under `src/`, a root `proxy.js` is
silently ignored). RLS: public read on the demo run (`is_public`
true) and its attempts, plus revision summary fields (version,
verdict, gain, noise, cost, time, drop reason, leak check) for
the landing; `delta_text` and playbook `full_text` stay
owner-only. Everything else is owner-scoped.

## 17. Findings and judgment calls (gate notes)

1. Dashboard organization (resolves DESIGN.md section 8
   finding 1): the strip wins. The runs list sits below the
   chart, grouped by revision, collapsed to the latest run per
   revision with a "Show all" expansion. This keeps the
   dashboard readable at 1440px without a second page.
2. Chart x-axis at 375px (resolves the phase-2 open item):
   show every other label. No rotation, no truncation to
   unreadable widths.
3. No tabs on Settings: two sections on one page. Tabs are
   for peer views, not for a short form. The guide's tab
   rules (selection follows focus, selected tab marked by
   shape not color alone, single-row scrolling) apply to the
   run-detail attempt expansion only in spirit: the attempt
   expansion is not a tablist, it is a disclosure, so no
   tab semantics are used there.
4. Held-out compare action added (section 14): the test row
   carries a "Compare with train/val" button opening a small
   Dialog, so `heldout_compared` has an honest trigger. The
   landing page does not invent engagement; the button is the
   event.
5. Daily run quota is shown, not edited, in Settings (section
   8.2). It is a phase-3 config value, default 12, and the
   "12 or higher" rule is stated on the page so a future edit
   cannot silently break the MVP day.
6. The model string is never hardcoded in UI copy (section
   6.1). The phase-0 pin (gpt-5-mini) retires Dec 11, 2026;
   phase-3 pins the replacement (gpt-6.1-terra or gpt-6-luna
   per the Dec 9 model check) and the UI shows whatever the
   run record says. No design-copy change is needed when the
   model changes.
7. Run deletion stays OUT. The long tail specs account delete
   only, plus run and account export. There is no uninstall
   surface: no GitHub App, no extension, no SDK in v1.
8. Modern-web-guidance checked for this blueprint (guides
   retrieved 2026-12-09): responsive-table, sortable-table,
   tabs, dialog, light-dismiss-a-dialog,
   validate-input-after-interaction. The table keeps the
   DESIGN.md horizontal-scroll rule at 375px instead of the
   guide's stacked-card transform, with the guide's wrapper
   semantics (keyboard-scrollable region, caption-named,
   sticky header, sticky first column) kept. Sortable headers
   use a button inside the `<th>` with `aria-sort` on the
   sorted column only, and reorder moves existing rows. Info
   dialogs light-dismiss; the destructive dialog uses the
   dirty-form guard instead of light-dismiss while DELETE is
   typed. Forms validate after interaction with the fix named
   in the error text.
9. The revision compare (section 7.1) is a Dialog, not a page.
   Two revisions side by side fit a dialog at 1120px max
   width; a third revision would need a page, and v1 compares
   two.
10. The demo run on the landing reuses the run detail
    components, read-only. No second implementation of the
    attempts table, the interval bar, or the provenance line.
    If the two drift, the landing is wrong by definition.
11. Run model, resolved by review (gate decision 9): a run is
    one revision replayed on one split (PLAN 0.5), so the
    landing aggregates three runs of one revision and run
    detail shows one. The MVP day is 11 runs, not 6: 3
    baselines times train/val (6), 2 iterations times train/val
    (4), 1 held-out run. The daily run quota default is 12
    (11 plus one of slack), and the per-run dollar cap is
    $0.25 (half the PLAN 0.3 $0.50 target for a 50-task
    train/val replay). The 11-run day costs about $2.75 at
    target, inside the $5 daily cap. The earlier "6 or higher"
    quota rule in DESIGN.md counted replays as runs; this
    blueprint corrects the arithmetic.
12. Time renders against the measured baseline band, not a
    fixed cap (gate decision 9): 5 minutes is the per-attempt
    cap, and the strip and run detail show time against the
    band upper bound from the run record. The gallery demo data
    showing "5m" is a placeholder.
13. IntervalBar gains optional `low` and `high` props in
    phase-4 (section 16): the server stays the source of truth
    for the interval, and the built component currently
    computes it client-side from counts. When the props are
    present, the server values win; when absent, the client
    computes. One-line change, recorded in the DESIGN.md
    design-copy amendments.
14. Public revision feed (section 16): the landing shows the
    promoted gain and dropped revisions, but PLAN RLS allows
    public read only on the demo run. Phase-3 adds public read
    on revision summary fields (no delta text, no playbook
    text) and a public revisions list endpoint.
15. The dashboard chart differs from the gallery demo chart
    (section 5.2): the gallery plots val plus cost on a right
    axis; the product chart plots val plus train with a Wilson
    band and no cost axis. Phase-4 builds the product chart as
    specced; the gallery chart is a component demo, not the
    product chart.
16. Token caps are read-only in Settings (section 8.1): dollar
    caps are the control the user changes, token caps are
    phase-3 config from the 8,000-token per-attempt cap, shown
    with usage meters in section 8.2.
17. Review fixes to the gallery, done in phase-4: sort a new
    column ascending on first click, and put `aria-sort` on
    the `<th>`, not the button (section 3.1). Both are one-line
    fixes; the copy is the spec and the gallery follows it.
18. The diff viewer is a new file in this repo
    (`src/components/diff-viewer.jsx`, section 7.2). There is
    no diff component to port from project 5: its diff display
    was the Astryx CodeBlock, dropped with Astryx.
19. Revision compare moved from the strip to the playbook
    cards (section 7.1): the built strip has no compare
    affordance, and there is no Checkbox component in the
    phase-2 system, so compare uses Button plus `aria-pressed`,
    the filter-chip pattern. Recorded in the DESIGN.md
    design-copy amendments.

## 18. Decisions needed (gate)

Abdullah answers these before approval. One clear
recommendation per item.

1. Approve the screen list and order: landing, dashboard,
   run detail, playbook plus revision detail, settings,
   login, docs, terms, privacy, 404, error. No separate
   `/runs` page; the dashboard carries the runs list.
   Recommendation: approve. The list matches the brief and
   PLAN 0.6, and every screen has its blueprint entry here.
2. Approve the dashboard organization: strip first, chart
   second, runs grouped by revision and collapsed to the
   latest run per revision with "Show all". Recommendation:
   approve. It resolves the phase-1 open finding and keeps
   one page readable at 1440px.
3. Approve the verdict language and the null-result rule:
   kept, dropped, capped, null result as first-class states,
   never styled as an error. Recommendation: approve. It
   is the honest-number rule applied to verdicts.
4. Approve the long tail: account delete only (typed DELETE,
   cascade, server-log audit), run and account export, no
   run delete, no uninstall surface in v1. Recommendation:
   approve. Run deletion is OUT per PLAN 0.1, and there is
   no integration to uninstall.
5. Approve the held-out compare action (test row button,
   small Dialog, fires `heldout_compared`) and the analytics
   event map (8 events, section 14). Recommendation:
   approve. Without the button, the held-out event would
   have no honest trigger.
6. Approve the settings shape: caps editable (dollars per
   iteration $1.00, per run $0.25, per day $5.00; iterations
   per day 3), token caps shown read-only with usage, daily
   run quota shown not edited, default 12 with the "12 or
   higher" rule stated. Recommendation: approve. The dollar
   defaults follow the PLAN 0.3 cost target, and the token
   caps stay config so the form stays short.
7. Approve the model display rule: the UI shows the model
   string from the run record and never hardcodes a model
   name, so the phase-3 model swap (gpt-5-mini retires Dec
   11) needs no UI change. Recommendation: approve.
8. Confirm phase-3 starts Thu Dec 10. Recommendation: yes.
   Phase-6 still lands Sun Dec 13. Still his before
   phase-3: an OpenAI API key (dedicated project, hard
   monthly limit) plus an E2B account and key; the model
   pin itself is a phase-3 decision between gpt-6.1-terra
   and gpt-6-luna now that gpt-5-mini retires Dec 11.
9. Approve the run model and the corrected arithmetic: one run
   is one revision on one split; the MVP day is 11 runs (3
   baselines times train/val, 2 iterations times train/val,
   1 held-out); the daily run quota default is 12; the
   per-run dollar cap is $0.25 and the per-iteration cap is
   $1.00. Recommendation: approve. The earlier "6 or higher"
   quota rule counted replays as runs; the 11-run count is
   what PLAN 0.3 and PLAN 0.5 actually imply, and the $2.75
   MVP-day cost at target still fits the $5 daily cap.

---

Gate note: design-copy ends here. APPROVED 2026-12-13 by
Abdullah: all 9 decisions in section 18 kept as written, no
vetoes. Model pinned at approval: gpt-6-luna (fits the $5/day,
$0.25/run, and $1.00/iteration caps; gpt-5-mini retired Dec 11,
gpt-6.1-terra rejected on cost). Decision 8's dates were stale
at approval: the gate parked Dec 10 to 13, so phase-3 (backend)
runs Mon Dec 14 and phase-6 lands Thu Dec 17. The OpenAI and
E2B keys do not block phase-3 (stub LLM adapter plus local
Docker sandbox); they only gate the real demo run.
