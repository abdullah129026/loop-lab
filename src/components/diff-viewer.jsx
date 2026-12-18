"use client";

// Playbook diff (DESIGN-COPY 7.2). Plain on purpose: the delta text
// only, added lines green, removed lines red, context zinc, mono,
// line numbers. Lines prefixed with + or - in the delta keep that
// meaning; unprefixed delta text renders as added, because a delta
// is what the Curator added.
export function DiffViewer({ deltaText, parentText, fullText }) {
  const lines = diffLines(deltaText, parentText, fullText);
  if (lines.length === 0) {
    return <p className="text-sm text-text-secondary">No delta recorded for this revision.</p>;
  }
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Playbook diff"
      className="overflow-x-auto rounded-[10px] border border-border bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <pre className="min-w-full p-0 font-mono text-xs leading-5">
        {lines.map((line, i) => (
          <span
            key={i}
            className={
              line.kind === "add"
                ? "flex bg-badge-pass-bg/40 text-badge-pass-text"
                : line.kind === "remove"
                  ? "flex bg-badge-fail-bg/40 text-badge-fail-text"
                  : "flex text-text-secondary"
            }
          >
            <span aria-hidden="true" className="w-10 shrink-0 select-none pr-3 text-right text-text-faint">
              {i + 1}
            </span>
            <span aria-hidden="true" className="w-4 shrink-0 select-none">
              {line.kind === "add" ? "+" : line.kind === "remove" ? "-" : " "}
            </span>
            <span className="whitespace-pre-wrap break-words pr-4">{line.text || " "}</span>
          </span>
        ))}
      </pre>
    </div>
  );
}

function diffLines(deltaText, parentText, fullText) {
  if (deltaText && deltaText.trim()) {
    return deltaText.replace(/\r\n/g, "\n").split("\n").map((raw) => {
      if (raw.startsWith("+")) return { kind: "add", text: raw.slice(1).trimStart() };
      if (raw.startsWith("-")) return { kind: "remove", text: raw.slice(1).trimStart() };
      return { kind: "add", text: raw };
    });
  }
  // No delta stored: fall back to lines the full text has that the
  // parent does not, so the page still shows what changed.
  if (fullText) {
    const parent = new Set((parentText || "").split("\n"));
    return fullText
      .split("\n")
      .filter((line) => line.trim() && !parent.has(line))
      .map((text) => ({ kind: "add", text }));
  }
  return [];
}
