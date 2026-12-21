"use client";

import { useMemo, useState } from "react";
import { slugify } from "@/lib/slug";
import type { JobView } from "@/lib/types";
import { CheckIcon, CopyIcon, DownloadIcon, SparklesIcon } from "./icons";
import { Markdown, extractHeadings } from "./markdown";

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path (e.g. non-secure context).
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function ReportView({ job }: { job: JobView }) {
  const report = job.report ?? "";
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );

  const headings = useMemo(() => extractHeadings(report), [report]);
  const wordCount = useMemo(
    () => (report.trim() ? report.trim().split(/\s+/).length : 0),
    [report],
  );
  const readMinutes = Math.max(1, Math.round(wordCount / 200));

  const handleCopy = async () => {
    const ok = await copyText(report);
    setCopyState(ok ? "copied" : "failed");
    window.setTimeout(() => setCopyState("idle"), 1800);
  };

  const handleDownload = () => {
    const base =
      slugify(job.request.company || job.request.competitors.join("-vs-")) ||
      "competitor-analysis";
    const blob = new Blob([report], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${base}.md`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <article className="animate-fade-up overflow-hidden rounded-2xl border border-line bg-surface/70 backdrop-blur-xl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-5 sm:px-6 xl:px-8 xl:py-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent xl:h-12 xl:w-12">
            <SparklesIcon className="h-5 w-5 xl:h-6 xl:w-6" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-foreground xl:text-xl">
              Intelligence report
            </p>
            <p className="mt-0.5 text-sm font-medium text-muted xl:text-base">
              {wordCount > 0
                ? `${wordCount.toLocaleString()} words · ${readMinutes} min read`
                : "No report content"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!report}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white/[0.02] px-3.5 text-sm font-semibold text-muted transition hover:border-accent/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 xl:h-11 xl:px-4 xl:text-base"
          >
            {copyState === "copied" ? (
              <CheckIcon className="h-4 w-4 text-yellow-300" />
            ) : (
              <CopyIcon className="h-4 w-4" />
            )}
            {copyState === "copied"
              ? "Copied"
              : copyState === "failed"
                ? "Copy failed"
                : "Copy markdown"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!report}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-white/[0.02] px-3.5 text-sm font-semibold text-muted transition hover:border-accent/40 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 xl:h-11 xl:px-4 xl:text-base"
          >
            <DownloadIcon className="h-4 w-4" />
            Download
          </button>
        </div>
      </header>

      {headings.length > 1 ? (
        <nav
          aria-label="Report sections"
          className="flex gap-2 overflow-x-auto border-b border-line px-5 py-3.5 sm:px-6 xl:px-8"
        >
          {headings.map((heading) => (
            <button
              key={heading.id}
              type="button"
              onClick={() =>
                document
                  .getElementById(heading.id)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className="shrink-0 rounded-full border border-line bg-white/[0.02] px-3.5 py-1.5 text-xs font-medium text-muted transition hover:border-accent/40 hover:bg-accent/[0.06] hover:text-foreground xl:text-sm"
            >
              {heading.text}
            </button>
          ))}
        </nav>
      ) : null}

      <div className="px-5 py-7 sm:px-8 sm:py-9 xl:px-12 xl:py-12 2xl:px-16 2xl:py-14">
        {report ? (
          <Markdown content={report} />
        ) : (
          <p className="py-10 text-center text-base font-medium text-muted">
            This run completed without a report.
          </p>
        )}
      </div>
    </article>
  );
}
