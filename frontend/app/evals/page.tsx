import Link from "next/link";
import { Suspense } from "react";
import { Markdown } from "@/components/markdown";
import { forward, upstreamHeaders } from "@/lib/backend";

interface Evaluation {
  finishedAt: string;
  mode: "sample" | "live";
  passed: number;
  total: number;
  results: {
    competitors: string[];
    focus: string;
    durationMs: number;
    report: string;
    failed: boolean;
    checks: { label: string; passed: boolean }[];
  }[];
}

async function Latest() {
  const response = await forward("/api/evals/latest", { headers: upstreamHeaders() });
  if (!response.ok) {
    return <p role="alert">Couldn’t load the report (HTTP {response.status}). Check the backend connection and API key, then refresh.</p>;
  }
  const run: Evaluation | null = await response.json();
  if (!run) return <p>No runs yet. Run <code>npm run eval</code> in the repository and refresh this page.</p>;

  return (
    <>
      <section className="rounded-2xl border border-line bg-surface p-6">
        <p className="text-sm font-semibold text-accent">
          {run.mode === "live" ? "Live agent" : "Sample reports · No model calls"}
        </p>
        <h2 className="my-3 text-3xl font-bold">{run.passed} / {run.total} checks passed</h2>
        <p className="text-sm text-muted">
          {new Date(run.finishedAt).toUTCString()} · Checks cover wording and structure. Factual accuracy is unverified.
        </p>
      </section>
      {run.results.map(result => (
        <article key={result.competitors.join()} className="rounded-2xl border border-line p-6">
          <h2 className="text-xl font-semibold">{result.competitors.join(" vs ")}</h2>
          <p className="mt-1 text-sm text-muted">{result.focus} · {result.durationMs} ms</p>
          {result.failed ? (
            <p className="mt-4 text-rose-300">Agent run failed. All checks count as failed. See the CLI output for details.</p>
          ) : (
            <>
              <ul className="my-5 grid gap-2 text-sm sm:grid-cols-2">
                {result.checks.map(check => (
                  <li key={check.label}>
                    <span className={check.passed ? "text-emerald-300" : "text-rose-300"}>
                      {check.passed ? "Pass" : "Fail"}
                    </span>{" · "}{check.label}
                  </li>
                ))}
              </ul>
              <details className="border-t border-line pt-4">
                <summary className="cursor-pointer text-sm font-semibold text-accent">View report</summary>
                <Markdown className="mt-5 overflow-x-auto" content={result.report} />
              </details>
            </>
          )}
        </article>
      ))}
    </>
  );
}

export default function EvalsPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-5 py-10">
      <Link href="/" className="text-sm text-accent">← DeepAgent console</Link>
      <h1 className="text-3xl font-bold tracking-tight">Latest evaluation</h1>
      <Suspense fallback={<p>Loading evaluation…</p>}><Latest /></Suspense>
    </main>
  );
}
