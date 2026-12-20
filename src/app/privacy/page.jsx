import { PageHeader, Shell } from "@/components/shell";

export const metadata = { title: "Privacy" };

const SECTIONS = [
  ["What is collected", "The account email, run records (split, status, pass counts, intervals, tokens, time), attempt records (verdict, failing test names, grade reason), transcripts with secrets redacted at write time, and product events as aggregates only."],
  ["What is not collected", "No transcript content goes into analytics. No per-user LLM keys exist in v1; the model runs on one free-tier key owned by the project. No tracking beyond the eight product events in the method doc."],
  ["Where it lives", "Supabase holds the database, auth, and private transcript storage. Vercel serves the app. Render runs the worker, and grading runs in a sandbox on that worker (E2B is the planned sandbox provider). Test bodies sit in a private bucket only the grader reads."],
  ["Retention", "Runs are kept until the account is deleted; they are the record the numbers stand on. Transcripts stay in the storage bucket, referenced from attempt rows, never inlined into pages or exports."],
  ["Export and delete", "Settings exports everything the account owns as one JSON file, transcript references only. Deleting the account removes the profile, runs, attempts, reflections, budgets, events, and transcript files. The public demo run goes offline with it."],
  ["Contact", "Questions go through the repo: github.com/abdullah129026/loop-lab."],
];

export default function PrivacyPage() {
  return (
    <Shell>
      <PageHeader eyebrow="Privacy" title="Privacy" sentence="Last updated 20 December 2026." />
      <div className="flex max-w-3xl flex-col gap-8">
        {SECTIONS.map(([title, text]) => (
          <section key={title} aria-label={title}>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-2 leading-7 text-text-secondary">{text}</p>
          </section>
        ))}
      </div>
    </Shell>
  );
}
