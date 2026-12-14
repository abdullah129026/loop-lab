// Seed Loop Lab: demo task set, baseline playbook, budget rows, meta.
//
//   node scripts/seed.mjs --dry-run        print the plan, no network
//   node scripts/seed.mjs                  upsert into Supabase
//   node scripts/seed.mjs --upload-tests   also upload test bodies to
//                                          the private test-bodies bucket
//
// Env for a real run: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// No dependencies: fetch plus node:crypto. Idempotent: re-running
// updates the task set, tasks, and playbook in place, and budget
// rows are insert-only so a re-seed never resets used_tokens.
//
// Test bodies are not written to the database. They live in
// scripts/tasks.json and, after --upload-tests, in the test-bodies
// bucket where only the service role (the grader) can read them.
// Reference solutions are hashed here and stored nowhere else.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dryRun = process.argv.includes("--dry-run");
const uploadTests = process.argv.includes("--upload-tests");

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

// Baseline playbook, version 0. Short on purpose: the loop earns
// every line it adds, and the baseline is what revisions are
// measured against.
const BASELINE_PLAYBOOK = `# Playbook v0 (baseline)

Write one Python function that satisfies the docstring.

- Read the docstring twice. Note the edge cases it names: empty
  input, single item, negative values, duplicates.
- Handle the named edge cases first, then the general case.
- Prefer plain loops and built-ins over clever one-liners.
- Do not print. Return the value.
- Before finishing, trace one example from the docstring by hand.
`;

// Token caps (free tier, no dollar budget): one run, one iteration,
// one day. The day cap sits at the provider daily allowance; the
// run and iteration caps stop one job from eating the whole day.
const BUDGETS = [
  { scope: "run", token_cap: 60000 },
  { scope: "iteration", token_cap: 120000 },
  { scope: "day", token_cap: 200000 },
];

function loadTasks() {
  const here = dirname(fileURLToPath(import.meta.url));
  const data = JSON.parse(readFileSync(join(here, "tasks.json"), "utf8"));
  const tasks = data.tasks;
  const slugs = new Set(tasks.map((t) => t.slug));
  if (slugs.size !== tasks.length) throw new Error("duplicate task slug in tasks.json");
  for (const t of tasks) {
    for (const field of ["slug", "split", "title", "prompt", "test_code", "reference_solution"]) {
      if (!t[field]) throw new Error(`task ${t.slug ?? "?"} is missing ${field}`);
    }
    if (!["train", "val", "test"].includes(t.split)) {
      throw new Error(`task ${t.slug} has bad split ${t.split}`);
    }
  }
  return data;
}

function buildPlan() {
  const data = loadTasks();
  const tasks = data.tasks.map((t) => {
    const testHash = sha256(t.test_code);
    return {
      slug: t.slug,
      split: t.split,
      title: t.title,
      prompt: t.prompt,
      // Entry point is the function name in the prompt signature;
      // the grader calls check(entry_point) in the sandbox.
      entry_point: (t.prompt.match(/^def\s+(\w+)\s*\(/m) || [])[1] ?? null,
      // Where the test body lives in the private bucket. The row
      // names it; the body itself never enters the DB.
      test_ref: `${data.version}/${t.slug}.py`,
      test_code: t.test_code,
      test_code_hash: testHash,
      reference_solution_hash: sha256(t.reference_solution),
      // Planted leak marker: unique per task, derived from the test
      // body hash so it never appears in the prompt. The leak check
      // greps playbooks, loop prompts, and transcripts for it.
      canary: `canary-${t.slug}-${sha256(t.slug + t.test_code).slice(0, 8)}`,
    };
  });
  const counts = { train: 0, val: 0, test: 0 };
  for (const t of tasks) counts[t.split] += 1;

  // Content hash covers prompts, test hashes, and split assignment
  // in slug order, so the same set always hashes the same.
  const canonical = tasks
    .slice()
    .sort((a, b) => a.slug.localeCompare(b.slug))
    .map((t) => [t.slug, t.split, t.prompt, t.test_code_hash, t.reference_solution_hash].join("\n"))
    .join("\n---\n");

  const now = new Date();
  const windowStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  ).toISOString();

  return {
    taskSet: {
      version: data.version,
      source: data.source,
      content_hash: sha256(canonical),
      train_count: counts.train,
      val_count: counts.val,
      test_count: counts.test,
    },
    tasks,
    playbook: {
      version: 0,
      full_text: BASELINE_PLAYBOOK,
      content_hash: sha256(BASELINE_PLAYBOOK),
      parent_id: null,
    },
    budgets: BUDGETS.map((b) => ({
      ...b,
      usd_cap: 0,
      window_start: windowStart,
    })),
    meta: [
      { key: "schema_version", value: "1" },
      { key: "seeded_task_set_version", value: data.version },
    ],
  };
}

function printPlan(plan) {
  const { taskSet, tasks, playbook, budgets, meta } = plan;
  console.log(`task set ${taskSet.version} (${taskSet.source})`);
  console.log(
    `  splits: train ${taskSet.train_count}, val ${taskSet.val_count}, test ${taskSet.test_count}`,
  );
  console.log(`  content_hash ${taskSet.content_hash}`);
  for (const t of tasks) {
    console.log(`  task ${t.split.padEnd(5)} ${t.slug} canary ${t.canary}`);
  }
  console.log(`playbook version ${playbook.version}, content_hash ${playbook.content_hash}`);
  for (const b of budgets) {
    console.log(`budget ${b.scope}: token_cap ${b.token_cap}, window_start ${b.window_start}`);
  }
  for (const m of meta) console.log(`meta ${m.key} = ${m.value}`);
  console.log(
    uploadTests
      ? `test bodies: upload ${tasks.length} files to test-bodies/${taskSet.version}/`
      : "test bodies: not uploaded (pass --upload-tests at deploy time)",
  );
}

async function main() {
  const plan = buildPlan();
  printPlan(plan);
  if (dryRun) {
    console.log("dry run: no network calls made");
    return;
  }

  const base = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!base || !key) {
    console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for a real seed");
    process.exit(1);
  }

  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };

  async function upsert(table, rows, onConflict, ignoreDuplicates = false) {
    const res = await fetch(`${base}/rest/v1/${table}?on_conflict=${onConflict}`, {
      method: "POST",
      headers: {
        ...headers,
        Prefer: `resolution=${ignoreDuplicates ? "ignore-duplicates" : "merge-duplicates"},return=representation`,
      },
      body: JSON.stringify(rows),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`upsert ${table} failed: HTTP ${res.status} ${text.slice(0, 300)}`);
    }
    return text ? JSON.parse(text) : [];
  }

  const [taskSetRow] = await upsert("task_sets", [plan.taskSet], "version");
  console.log(`task_sets: ${taskSetRow.version} (${taskSetRow.id})`);

  // Strip test_code before the insert: bodies never enter the DB.
  const taskRows = plan.tasks.map(({ test_code, ...row }) => ({
    ...row,
    task_set_id: taskSetRow.id,
  }));
  const inserted = await upsert("tasks", taskRows, "task_set_id,slug");
  console.log(`tasks: ${inserted.length} upserted`);

  const [playbookRow] = await upsert("playbooks", [plan.playbook], "version");
  console.log(`playbooks: version ${playbookRow.version} (${playbookRow.id})`);

  // Insert-only: a re-seed must not reset used_tokens mid-day.
  const budgetRows = await upsert("budgets", plan.budgets, "scope,window_start", true);
  console.log(
    budgetRows.length
      ? `budgets: ${budgetRows.length} rows created for ${plan.budgets[0].window_start}`
      : "budgets: rows already exist for this window, left untouched",
  );

  await upsert("meta", plan.meta, "key");
  console.log(`meta: ${plan.meta.length} rows upserted`);

  if (uploadTests) {
    for (const t of plan.tasks) {
      const path = t.test_ref;
      const res = await fetch(`${base}/storage/v1/object/test-bodies/${path}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "text/x-python", "x-upsert": "true" },
        body: t.test_code,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`upload ${path} failed: HTTP ${res.status} ${text.slice(0, 300)}`);
      }
      console.log(`test-bodies/${path} uploaded`);
    }
  }

  console.log("seed done");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
