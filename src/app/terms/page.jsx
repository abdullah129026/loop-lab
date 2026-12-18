import { PageHeader, Shell } from "@/components/shell";

export const metadata = { title: "Terms" };

const SECTIONS = [
  ["What this is", "Loop Lab is a portfolio demo. It runs an agent on coding tasks, grades the attempts, and rewrites the agent playbook from the failures. It is free, and it comes with no warranty."],
  ["Acceptable use", "Do not try to break the sandbox, exfiltrate the test set, or use the runs to attack anything. The test files are hidden on purpose; probing for them ends the experiment for everyone."],
  ["Accounts", "There is one account in v1, signed in with a magic link. There is no sign-up. If you are reading this without an account, the public demo run is the whole product surface, and that is by design."],
  ["Data", "Runs, attempts, and transcripts are stored so numbers can be checked later. Secret values are redacted from transcripts at write time. Export and delete live in Settings for the account holder."],
  ["Availability", "The app runs on free tiers. The worker sleeps when idle and takes about a minute to wake. There is no uptime promise, and a run can cap when the daily token budget runs out."],
  ["Changes", "These terms change with a changelog entry in the repo. The version on this page is the current one."],
];

export default function TermsPage() {
  return (
    <Shell>
      <PageHeader eyebrow="Terms" title="Terms" sentence="Last updated 18 December 2026." />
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
