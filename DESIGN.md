# Loop Lab - DESIGN.md (phase-1)

Status: phase-1 done 2026-12-07, APPROVED 2026-12-07 18:20 PKT (all 8 decisions in section 9 approved as a block, no vetoes).
Phase-2 done 2026-12-08, APPROVED 2026-12-08 23:11 PKT (all 4 decisions in section 11 approved as a block, no vetoes).
Repo: abdullah129026/loop-lab. Brief approved 2026-12-03.
Plan approved 2026-12-06 (PLAN.md). Deadline: Sun 2026-12-13.

One line: run an agent, grade it, rewrite its playbook from the
failures, and prove the next run is better.

## 1. Direction: the lab bench

One committed direction. Loop Lab is an instrument panel, not a
marketing site and not a scoreboard. The product's job is to make
one claim checkable: did the loop make the agent better, by how
much, at what cost, and can a stranger verify it from the table
alone. The design serves that job.

The visual language is a lab bench at night. Dark surfaces, hairline
borders, dense tables, numbers set large with their uncertainty
shown next to them. Nothing decorative competes with a number. The
landing page is the one place with atmosphere: a quiet animated
background behind the hero, and then the numbers take over.

Three rules carry the whole direction:

1. Every pass rate is a point with an interval, never a bare
   number. A percentage without its Wilson interval is a claim,
   not a measurement, and this product does not print claims.
2. Color is verdict only. Chrome is monochrome. Green, red, and
   amber appear only where the product has judged something:
   pass, fail, kept, dropped, capped. Everything else is zinc.
3. Change over time is the story. The dashboard is organized
   around revisions, not around the latest run. A visitor should
   see the playbook getting better, or not getting better, in one
   glance at the revision strip.

What this is not: no purple gradients, no glassmorphism, no hero
illustration, no stock dashboard template. The Astryx standard is
dropped (2026-11-24). The frontend standard is shadcn/ui plus its
sub-registries (Magic UI, Aceternity UI, React Bits, 21st.dev).
Inter is the typeface. The lively rule applies: rows animate in
staggered, values tick live, status dots pulse, numbers count up,
sorting animates rows into place, filtering crossfades, expanding
rows slide open, progress bars fill. Every component moves with
intent, not just the hero.

## 2. Tokens as law

These values are law. Phase-2 copies them into `globals.css` as
Tailwind v4 CSS variables (OKLCH in the file, hex here is the
source of truth) and phase-2 verifies them in the built output.
Do not invent a new color, radius, or size in phase-4. If a screen
needs a token that is not here, add it to this file first.

### 2.1 Palette (dark-only in v1, see decision 1)

| Token | Hex | Use |
|---|---|---|
| `--background` | `#09090B` | Page background |
| `--surface` | `#101013` | Card background |
| `--surface-raised` | `#17171A` | Raised card, table header, popover |
| `--border` | `#26262B` | Hairline borders, dividers |
| `--border-strong` | `#3A3A40` | Focused or hovered borders |
| `--text-primary` | `#FAFAFA` | Headings, metric values, body |
| `--text-secondary` | `#A1A1AA` | Body secondary, meta, table text |
| `--text-faint` | `#71717A` | Large text and decorative marks only |
| `--action` | `#FAFAFA` | Primary button background |
| `--action-text` | `#18181B` | Text on the primary button |
| `--pass` | `#4ADE80` | Pass, kept, improved (text on dark) |
| `--fail` | `#F87171` | Fail, dropped (text on dark) |
| `--capped` | `#FBBF24` | Capped, warning (text on dark) |
| `--interval` | `#A1A1AA` | Interval whiskers, baseline band |

Badge tints (filled badge background plus text on it):

| Badge | Background | Text | Use |
|---|---|---|---|
| pass / kept | `#14532D` | `#4ADE80` | Pass, kept revision |
| fail / dropped | `#450A0A` | `#FCA5A5` | Fail, dropped revision |
| capped | `#451A03` | `#FCD34D` | Capped run, cap warning |
| neutral | `#27272A` | `#A1A1AA` | Queued, running, info |

Contrast, measured 2026-12-07 against `#09090B` and `#101013`:
primary 19.1:1 and 18.2:1, secondary 7.8:1 and 7.4:1, pass
11.4:1 and 10.9:1, fail 7.2:1 and 6.9:1, capped 11.9:1 and
11.4:1. All pass WCAG AA for normal text. Faint `#71717A`
measures 4.1:1 on background and 3.9:1 on card, below 4.5:1, so
it is restricted to large text (24px and up, or 19px bold and
up) and non-text marks. Small text never uses faint; it uses secondary.
Badge tint pairs measure 5.2:1 (green), 8.5:1 (red), 10.4:1
(amber), all above 4.5:1.

Chart colors (shadcn `--chart-1` to `--chart-3`, three only):

| Token | Hex | Use |
|---|---|---|
| `--chart-1` | `#4ADE80` | Pass rate line, kept revisions |
| `--chart-2` | `#A1A1AA` | Baseline band, comparison series |
| `--chart-3` | `#FBBF24` | Cost, secondary axis |

No other chart colors exist. A fourth series is a design change,
not a code tweak.

### 2.2 Type

Inter for all UI text, loaded with `next/font/google`, weights
400, 500, 600, 700. JetBrains Mono for code, hashes, test names,
and transcript excerpts only, weights 400, 500. Metric numbers
use Inter with tabular figures (`font-variant-numeric:
tabular-nums`), never the mono face: a pass rate is a number a
human reads, not code.

| Style | Size / line-height | Weight | Tracking | Use |
|---|---|---|---|---|
| Display | 40px / 44px (32px mobile) | 600 | -0.02em | Hero verdict line |
| H1 | 28px / 34px | 600 | -0.01em | Page title |
| H2 | 20px / 28px | 600 | 0 | Section title |
| H3 | 16px / 24px | 600 | 0 | Card title |
| Body | 15px / 24px | 400 | 0 | Prose, descriptions |
| Table cell | 14px / 20px | 400 | 0 | Table rows |
| Caption | 12px / 16px | 500 | 0 | Meta, helper text |
| Eyebrow | 12px / 16px | 500 | 0.08em, uppercase | Section labels, table headers |
| Metric | 32px / 36px | 600 | -0.01em, tabular | Pass rate, cost, time |
| Mono | 13px / 20px | 400 | 0 | Code, hashes, test names |

### 2.3 Spacing, radius, shadow

Spacing is a 4px base. Section gap 48px desktop, 32px mobile.
Card padding 20px (24px desktop). Stack gaps 8, 12, 16, 24.
Table row height 44px balanced density (compact 36px,
spacious 52px, user-switchable, persisted, same rule as
project 5).

Radius: cards 10px (`0.625rem`, the shadcn v4 default),
inputs and buttons 8px, badges and pills 999px. No other
radius values.

Shadow: dark UI carries separation with hairline borders, not
shadows. One shadow exists, for dialogs and popovers only:
`0 8px 30px rgba(0, 0, 0, 0.5)`. Cards have no shadow.

Borders: hairline full borders everywhere. Never a colored
one-sided accent border on any component (standing rule).

### 2.4 Motion

Timings: fast 150ms, medium 300ms, ease-out
`cubic-bezier(0.22, 1, 0.36, 1)`. Lively, per the standing
rule, and always in service of the data:

- Pass rates and costs count up on load (Magic UI
  NumberTicker, spring, 300ms).
- Table rows animate in staggered, 40ms apart, on first load.
- The running status dot pulses on a 2s cycle.
- Sorting animates rows into place; filtering crossfades.
- Expanding a run row or attempt slides open (300ms).
- Progress bars fill; the run progress bar updates on the 5s
  poll, never faster.
- The landing hero background drifts slowly (Aceternity
  Background Beams). It is the only ambient motion on the site.

`prefers-reduced-motion: reduce` turns all of it off: numbers
appear whole, rows appear at once, no pulse, no drift. Motion
never carries information on its own: a pulsing dot is always
paired with the word "running", a filled bar with a percent
label.

### 2.5 Icons

Lucide only (`lucide-react`), no emoji anywhere. Inline icons
16px, standalone icons 20px, stroke width 2. One icon per
meaning, fixed across the app: Play for run, Check for pass,
X for fail, ArrowUpRight for gain, ArrowDownRight for loss,
ShieldAlert for leak check, Clock for time, Coins for cost,
Copy for share link, GitBranch for revision. Do not swap icons
between screens.

## 3. Signature elements

Two elements carry the product's identity. Both are built in
phase-2 and reused on every results screen.

### 3.1 The interval bar

Every pass rate renders as a horizontal bar: a dot at the
measured rate, a whisker spanning the Wilson 95% interval,
and the interval written as text next to it ("18/25,
52% to 86%"). The bar sits on a 0 to 100 scale with faint
gridlines at 25, 50, 75. A bare "72%" never appears on a
results screen, in launch copy, or in the README. The
interval bar is the honest number made visible, and it is the
first thing a visitor should recognize as Loop Lab.

### 3.2 The revision strip

A horizontal timeline of playbook revisions on the dashboard
and the playbook page. Each revision is a node: version number,
kept or dropped mark (green check or red x, plus the word),
paired gain on val with its noise band, and cost and time
against their bands. Dropped revisions stay visible with their
reason; hiding them would hide the loop's work. Clicking a
node opens the revision detail with its playbook diff. The
strip is the dashboard's organizing element: the chart below
it plots the same revisions.

## 4. Component map

Phase-2 builds these from shadcn/ui (copied source in
`components/ui`, owned and editable) plus the named registry
pieces. App code stays plain `.js`/`.jsx`; copied components
are `.jsx` vendor code (the shadcn v4 CLI copies JS, not TS, for
a JS project). The primitives are Base UI (`@base-ui/react`),
not Radix: shadcn v4 moved, and the phase-1 draft's Radix note
is stale. Composition uses Base UI's `render=` prop, not
Radix's `asChild` (using `asChild` renders a nested button and
a hydration error).

shadcn/ui core: button, card, badge, table, tabs, dialog,
alert-dialog, select, input, label, form, progress, skeleton,
tooltip, separator, sonner (toast), chart (Recharts 3 wrapper,
`npx shadcn@latest add chart`).

Registry pieces: `@magicui/number-ticker` (counting metric
numbers), `@aceternity/background-beams` (landing hero
background only, nowhere else).
Pins, checked on the npm registry 2026-12-07, re-verify at
install in phase-2: Next 16.5.0, React 19.3.1, Tailwind CSS
4.3.5, recharts 3.11.3 (the shadcn chart registry item pins
recharts 3.8.0 as of its last check, so the install-time pin
wins and is recorded), motion 15.0.1 (Magic UI's animation
engine, not framer-motion), lucide-react 1.88.0. Inter and
JetBrains Mono come from `next/font/google`, no version pin.
Install-time pins, 2026-12-08: Next 16.5.1 (patch bump),
recharts 3.8.0 exact (the registry pin wins, per decision 7),
shadcn CLI 4.24.1, style base-nova, `@base-ui/react` 1.9.0.
The rest match the list above.

Component states, all intentional in phase-2: every button,
input, and row in hover, active, focus (visible ring, defined
below), disabled, loading, error, and empty states. A component
is not done until every state looks deliberate. Focus rings are
mandatory on all interactive elements; the ring color is
`--text-primary` at 2px with a 2px offset, never removed.

Tables: density switch (compact, balanced, spacious,
balanced default, persisted), sortable columns with the sort
direction shown, filter chips, "Showing N of M", pagination
past one page. At 375px tables scroll horizontally inside a
keyboard-scrollable region with a sticky first column for the
task or revision name, per the responsive-table pattern. No
table is rebuilt as stacked cards.

Dialogs: AlertDialog for destructive actions (revoke a token,
delete an account), Dialog for the rest. Typed confirmation
for account delete is built from primitives, as in project 5:
AlertDialog has no text-input slot.

## 5. User flows

Five critical flows, with edge states noted. Phase-4 builds
in this order. Screens: landing, dashboard, run detail,
playbook, settings, login, docs, terms, privacy, 404, error.

### Flow 1: view the public demo run (signed out)

Landing loads with the hero verdict line ("the loop beat
noise" or "no improvement found"), the headline table with
intervals, and the demo run embedded below. Below the hero,
in order: the five-step "how the loop works" (run, grade,
reflect, curate, replay, one sentence each), the method
section (train/val/test split, noise measurement, promotion
rule, leak check, short, no jargon wall), the demo run with
its provenance visible (task set version, playbook revision
hash, model and temperature, full per-task table), a
contamination note under the demo run (the task set is a
public benchmark subset, the model may have seen these tasks,
the numbers demo the loop machinery, not a claim about
general ability), and a failure-cases section showing where
the loop did not help. The held-out number sits below the
headline table as confirmation, labeled "directional, n=10",
never as the lead. The visitor scrolls to the run table,
opens a task row to see its grade, and copies the share link.
No sign-in wall anywhere on this flow.

Auth boundary: signed-out visitors get the landing with the
embedded demo run. A signed-out visit to `/dashboard`,
`/playbook`, or `/settings` redirects to `/login`.

Edge states: demo run not yet live shows the honest
placeholder ("the demo run has not completed yet"), never
fake numbers. A run that capped shows the capped banner with
the cap that fired. A null result is a first-class verdict
state with the interval shown, never styled as an error.

### Flow 2: run the baseline, start iteration 1 (signed in)

Abdullah opens the dashboard, sees the revision strip and the
baseline state, and starts a run. The run enqueues (202) and
the dashboard polls at 5s. Rows appear staggered as attempts
land, the progress bar fills, the running dot pulses, and the
pass rate counts up when the run finishes. Iteration 1 starts
from the playbook page: reflect, curate, replay, in that
order, each step visible.

Edge states: run queued (neutral badge, position in queue
shown), run capped mid-run (amber banner naming the cap,
attempts so far kept), run failed (red banner with the failure
reason and a retry action), worker asleep (first poll slow,
"waking the worker" state, about a minute on Render free).
Dashboard with zero runs shows an empty state with a "run the
baseline" call to action, not an empty strip. The iteration
cap is 3 loop iterations per day (PLAN 0.3); a run is not an
iteration, and the 6-replay MVP day (3 baselines, 2
iterations, held-out run) must fit inside the daily caps.
The per-user daily run quota is a separate number, left
unnumbered for phase-3 config, and it must be 6 or higher so
the MVP day fits.

### Flow 3: review a revision and its promotion decision

From the dashboard strip or the playbook page, Abdullah opens
a revision: the playbook diff (what the Curator added, one
delta at a time), the paired gain on val with the measured
noise next to it, time and cost against their bands, the leak
check result, and the verdict: kept or dropped with the
reason. Dropped revisions show the reason first, not buried.

Edge states: no revisions yet (playbook page shows baseline
only, with a "start iteration 1" call to action), a revision
blocked by a failed leak check (red banner, revision never
promoted, canary string named), a null result (kept count
zero, shown as a valid outcome with the interval, not as a
failure).

### Flow 4: inspect a failed attempt

From run detail, Abdullah opens a failed attempt: task title,
failing test names, the assertion excerpt, the first-wrong
step, step count, tokens, and time. The transcript excerpt
shows the tool calls in order. No full log is inlined; the
transcript lives in storage and is referenced.

Edge states: attempt still running (skeleton plus live
progress), attempt timed out (5-minute cap, shown as timeout
not as a hang), attempt stopped at the step cap (10 steps,
labeled "step limit") or the token cap (8,000 tokens, labeled
"token limit"), transcript redacted (secret values replaced
at write time, noted on the page).

### Flow 5: change caps in settings

Settings shows the current caps: dollars per iteration, per
run, per day, and iterations per day. Abdullah edits a cap,
saves, and the new value applies to the next run, never to a
running one. The page shows current usage against each cap
for today.

Edge states: cap set below current usage (warning, applies
from tomorrow), invalid value (inline validation, save
disabled until fixed), save failed (error banner, values
unchanged).

### Analytics events (PostHog, from PLAN 0.5)

Eight events, fired from the components named here, object
plus verb, detail in properties only: `run_viewed` (run detail
mounts), `run_replayed` (a revision is replayed on a split),
`playbook_diff_opened` (revision detail opens), `revision_compared`
(revision strip compare, with `revision_a` and `revision_b`),
`heldout_compared` (held-out number compared against train/val),
`run_link_copied` (share link copied), `run_created` (run
enqueue succeeds), `iteration_completed` (reflect plus curate
plus replay finishes). Activation is a visitor opening a
completed run and comparing two revisions, not signing up.
Aggregates only, no transcript content in event properties.

## 6. What phase-2 must verify

- Inter appears in the built CSS and in a server render, with
  zero fallback-stack-only mentions. Same check as project 5:
  build a scratch render and read the output, do not assume.
  The project 5 gotcha applies: a raw token override lets the
  fallback font back in under the coarse-pointer adaptation
  block, so verify the adaptation scope too.
- JetBrains Mono loads only where code renders, and never
  replaces Inter for metric numbers.
- The hex tokens in section 2 appear in the built CSS
  (converted to OKLCH by Tailwind v4, values equivalent).
- No purple gradient, no one-sided colored border, no emoji,
  no lorem ipsum anywhere in the gallery.
- The interval bar and revision strip render in the gallery
  with real data shapes, in all states (kept, dropped,
  capped, null result).

## 7. Non-goals for this design

No light theme in v1. No per-user theming. No custom chart
library: the shadcn chart wrapper on Recharts 3 is the only
chart path. No new animation library beyond motion (via
Magic UI) and the registry pieces named in section 4. Sign-up
is closed in v1: there is a login screen (magic link) only,
no sign-up page. No redesign of the auth screen beyond the
shadcn form pattern used in project 5.

## 8. Findings and open questions for phase-2

1. The dashboard has two competing organizations: the revision
   strip (section 3.2) and the runs list. The strip wins: the
   runs list sits below the chart, grouped by revision. If the
   strip plus chart plus runs list crowds the dashboard at
   1440px, the runs list collapses to the latest run per
   revision with a "show all" expansion, decided in phase-2.
2. The landing hero needs the verdict line before any run has
   completed. The honest placeholder is "the loop has not
   completed a run yet", set in the same Display style, so the
   page does not reflow when the first run lands.
3. Cost display: dollars per run render with two decimals
   ($0.50), and the daily cap meter shows dollars used of
   dollars allowed. Token counts render compact (12.4k). Both
   count up with NumberTicker.
4. The playbook diff viewer reuses the CodeBlock diff pattern
   from project 5 (isDiff), not a new component. The diff shows
   the delta text only, never a full playbook rewrite.

## 9. Decisions needed (gate)

Abdullah answers these before approval. One clear
recommendation per item.

1. Dark-only in v1, no light toggle. Recommendation: yes.
   A lab instrument reads best dark, it halves the token set,
   and it matches project 5. Light mode is a post-launch
   hook, not a v1 feature.
2. Monochrome chrome, color only on verdicts. Recommendation:
   yes. Green, red, and amber appear only where the product
   has judged something. Everything else is zinc.
3. Interval bar as the signature element; no bare percentages
   anywhere on results screens or in launch copy.
   Recommendation: yes. It is the honest number made visible
   and the first thing a visitor should recognize as Loop Lab.
4. Revision strip as the dashboard's organizing element, with
   the runs list grouped under it by revision. Recommendation:
   yes.
5. Inter for all UI text with tabular figures for metric
   numbers; JetBrains Mono only for code, hashes, and test
   names. Recommendation: yes.
6. Charts via the shadcn chart component (Recharts 3);
   counting numbers via Magic UI NumberTicker; landing hero
   background via Aceternity Background Beams, hero only.
   Recommendation: yes.
7. Pins recorded in section 4 (Next 16.5.0, React 19.3.1,
   Tailwind 4.3.5, recharts 3.11.3, motion 15.0.1,
   lucide-react 1.88.0), re-verified at install in phase-2,
   with the shadcn chart registry's recharts pin winning if
   it differs. Recommendation: pin at install, record any
   change in phase-2.
8. Verdict language: kept, dropped, capped, and null result
   are first-class states with their own styling; a null
   result is never styled as an error. Recommendation: yes.

---

Gate note: phase-1 APPROVED 2026-12-07 18:20 PKT. Abdullah approved all 8 decisions in section 9 as a block, no vetoes. Next: phase-2 (design system) in the Tue 2026-12-08 run.

---

## 10. Phase-2 findings (2026-12-08)

Reviewed by two reviewer agents (architecture + UI/UX) against
this file and the gallery screenshots; all findings below were
fixed and re-verified in the browser before the gate, except
where noted as open.

1. shadcn v4 uses `@base-ui/react`, not Radix (see section 4).
   Composition is `render=`, not `asChild`.
2. The v4 registry ships no form item. `form.jsx` is hand-written
   from the classic shadcn form: react-hook-form plus
   `cloneElement`, no Slot dependency. Two review fixes applied:
   a dead `if (!fieldContext)` check removed, and caller props
   now spread before the generated id/aria attributes so label
   association can never be silently broken.
3. BackgroundBeams registry code called `Math.random()` during
   render, which Next 16 prerendering rejects, and shipped
   cyan/purple gradient stops. Fixed: values drawn once in
   `useEffect`, monochrome zinc stops, delays capped at 3s,
   stroke opacity 0.6. Verified visible in the browser at 8s:
   faint diagonal zinc lines, quiet by design.
4. NumberTicker registry default hardcodes
   `text-black/dark:text-white`; changed to `text-foreground`.
   Reduced-motion returns the final value statically.
5. Focus ring: the spec (2px, text-primary, 2px offset) is now
   the implementation on button, input, select, badge, and tabs:
   `ring-2 ring-ring ring-offset-2 ring-offset-background`,
   verified visible in the browser on keyboard Tab.
6. Radii corrected to the spec: cards and dialogs 10px
   (`rounded-lg`), buttons and inputs 8px (`rounded-md`).
   The `--radius-xl/2xl/3xl/4xl` scale tokens stay in
   `globals.css` for future registry adds; no component uses
   them today.
7. The one spec shadow (`0 8px 30px rgba(0, 0, 0, 0.5)`) is
   the `--shadow-dialog` token, used on dialog, alert-dialog,
   select popover, chart tooltip, and tooltip.
8. zod 4.2.1 is installed and unused until phase-3 API
   validation. The shadcn CLI moved to devDependencies.
   `next-themes` stays: sonner uses it, and layout forces
   `theme="dark"`.
9. The revision strip now covers `capped` (amber, TriangleAlert)
   with an unknown-verdict fallback to null, so a capped
   revision can never crash phase-4. Cost and time render
   against their caps. Nodes are `min-w-56` with non-wrapping
   data lines; the strip scrolls, with a right-edge fade as
   the cue.
10. Density lives in the shared `useDensity` hook
    (`localStorage` key `ll-density`), not in the gallery, so
    phase-4 tables reuse it.
11. `--chart-4` and `--chart-5` repeat `--chart-2` on purpose,
    so a fourth series never invents a color. A fourth series
    is still a design change, not a code tweak.
12. Reduced motion: NumberTicker, BackgroundBeams, and the
    table row stagger gate on `useReducedMotion`; the global
    CSS block covers CSS animations. A live reduced-motion
    browser pass is still open (phase-5).
13. Next.js 16 notes, from the AGENTS.md `next dev` writes into
    the repo (committed): prerendering rejects `Math.random()`
    and `Date.now()` in client components unless wrapped in
    Suspense or moved into an effect; Cache Components and
    Partial Prefetching are on by default.
14. Two fixes were lost once and restored: the interval-bar dot
    clamp and the revision-strip nowrap were written, then
    wiped by a `git reset --hard` to sync the local clone
    before they were committed. Lesson: commit before syncing
    the clone, never after.
15. Open items for phase-4: row-sort animation uses motion
    `layout` in the gallery only, verify on real data; chart
    x-axis labels crowd at 375px, reduce tick count on small
    screens; the NumberTicker reads 0 in a static capture
    before it scrolls into view (it counts when seen, by
    design); dialog, alert-dialog, toast, and tooltip open
    states are screenshotted in the gallery run
    (`work/shots-ll/`).

## 11. Decisions needed (gate)

Phase-2 gate: the design system as built. One clear
recommendation per item.

1. Approve the design system as built: tokens in `globals.css`,
   the 17 shadcn components plus number-ticker and
   background-beams, the interval bar, verdict badge, and
   revision strip, all demoed in `/design-system` in every
   state. Recommendation: approve. The gallery, the build, the
   tests, and the screenshot sweep (16 shots, zero console
   errors, zero failed requests, no overflow at 375/768/1440)
   are all green.
2. Approve the deviations from the phase-1 draft: Base UI
   instead of Radix, recharts 3.8.0 (registry pin), Next
   16.5.1, the `--radius-xl/2xl/3xl/4xl` scale tokens kept
   unused, and `--chart-4/5` repeating `--chart-2`.
   Recommendation: approve. None of these changes what a
   visitor sees; they keep the system installable and honest.
3. Approve the review fixes applied in this run (section 10):
   no bare percentages anywhere in the gallery, spec radii,
   ring, and shadow, capped revision support, sticky first
   column, reduced-motion gating, shared density hook.
   Recommendation: approve. Both reviewers signed off with
   these applied; the UI/UX reviewer's one blocker is fixed
   and re-screenshotted.
4. Confirm design-copy starts Wed Dec 9. Recommendation: yes.
   Phase-6 still lands Sun Dec 13.

Gate note: phase-2 APPROVED 2026-12-08 23:11 PKT. Abdullah approved all 4 decisions in section 11 as a block, no vetoes. Next: design-copy in the Wed 2026-12-09 run.

---

## 12. Design-copy amendments (2026-12-09)

Added by the design-copy run. These amend the approved design
above; they change no token, no component, and no decision
Abdullah already approved. They are part of the design-copy
gate (DESIGN-COPY.md section 18).

1. Layout tokens, new: max content width 1120px for all pages,
   login card 400px max width. DESIGN-COPY.md uses them; they
   are recorded here first, per the "add it there first" rule.
2. `IntervalBar` gains optional `low` and `high` props in
   phase-4 (DESIGN-COPY.md section 16). The server stays the
   source of truth for the Wilson interval; when the props are
   present they win, when absent the component computes from
   counts as today.
3. Revision compare moves from the revision strip to the
   playbook cards (DESIGN-COPY.md section 7.1). The built strip
   has no compare affordance. DESIGN.md section 5 and the
   analytics list in section 5 now read "compare from the
   playbook page", not "revision strip compare".
4. Sort a new column ascending on first click, and put
   `aria-sort` on the `<th>`, not the button (DESIGN-COPY.md
   section 3.1). The gallery currently does the opposite on
   both points; phase-4 fixes the gallery to match.
5. The dashboard chart (val plus train with a Wilson band, no
   cost axis) differs from the gallery demo chart (val plus
   cost on a right axis, no train, no band). The gallery chart
   demos the Chart component; it is not the product chart.
