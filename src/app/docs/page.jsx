import { PageHeader, Shell } from "@/components/shell";

export const metadata = { title: "How Loop Lab works" };

// Docs (DESIGN-COPY 10): the method reference the landing links to.
const SECTIONS = [
  ["The loop", [
    "Run: the agent attempts each task with the current playbook, three tools only (read file, write file, run tests), at most 10 steps and 5 minutes per attempt.",
    "Grade: hidden tests grade every attempt in a sandbox. Pass or fail, no partial credit. The solver never sees the test bodies.",
    "Reflect: failures cluster into lessons. The reflector sees train and val failures only, never the test split.",
    "Curate: one delta joins the playbook. Nothing else changes, so the next replay measures that delta.",
    "Replay: the same tasks run again under the same model, temperature, and seed. Gain must beat the measured noise.",
  ]],
  ["The task set", [
    "60 function tasks with hidden tests, split 25 train, 25 val, 10 test, versioned by content hash. A task enters the set when its reference solution passes, an empty solution fails, and a second-solution sample agrees.",
    "The floor is 50 tasks. Below that, val shrinks first and test stays at 10, because the held-out run is the only untouched evidence.",
    "The set is a public benchmark subset. The model may have seen these tasks, so the numbers demo the loop machinery, not general ability.",
  ]],
  ["The promotion rule", [
    "A revision is kept only when its paired gain on val beats the measured baseline spread or one task, whichever is larger. Time and token cost must stay inside their baseline bands. All three metrics count equally.",
    "Promotion is decided on val only. Train fed the reflector, so deciding on train would be fitting to train. The test set runs once, at the end, on the final promoted revision, and with 10 tasks it is directional.",
    "A null result is a result. It stays on the dashboard with its interval, never styled as an error and never hidden.",
  ]],
  ["The leak check", [
    "Every test file carries a canary string that never appears in a task prompt. After every revision, the playbook, loop prompts, and transcripts are grepped for canaries. A hit blocks the revision and it is never promoted.",
    "Test bodies live in a private store only the grader reads. Solver, reflector, and curator prompts get an allow-list: task text, transcript, failing test names, error output. Never a test body, never expected output.",
  ]],
  ["Reproduce a number", [
    "Five things pin a run: task set version and content hash, playbook revision hash, model and exact version, temperature, and seed. All five are printed on the run detail page and in every export.",
    "The honest limits: a public benchmark subset with possible contamination, a held-out set of 10 tasks, and one pinned small model on a free tier. The claim is about the loop, not about the model.",
  ]],
];

export default function DocsPage() {
  return (
    <Shell>
      <PageHeader
        eyebrow="Docs"
        title="How Loop Lab works"
        sentence="The method in full: split, noise, promotion, leak check, and how to reproduce any number on this site."
      />
      <div className="flex max-w-3xl flex-col gap-10">
        {SECTIONS.map(([title, paragraphs]) => (
          <section key={title} aria-label={title}>
            <h2 className="text-lg font-semibold">{title}</h2>
            {paragraphs.map((p) => (
              <p key={p.slice(0, 24)} className="mt-2 leading-7 text-text-secondary">
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>
    </Shell>
  );
}
