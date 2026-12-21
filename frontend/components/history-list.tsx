"use client";

import { formatShortDate, statusDot, statusLabel } from "@/lib/format";
import type { RunMeta } from "@/lib/types";
import { ClockIcon, XIcon } from "./icons";

interface HistoryListProps {
  runs: RunMeta[];
  activeId: string | null;
  loadingId: string | null;
  onOpen: (run: RunMeta) => void;
  onRemove: (id: string) => void;
}

function runTitle(run: RunMeta): string {
  if (run.competitors.length <= 2) return run.competitors.join(" vs ");
  return `${run.competitors.slice(0, 2).join(", ")} +${run.competitors.length - 2}`;
}

export function HistoryList({
  runs,
  activeId,
  loadingId,
  onOpen,
  onRemove,
}: HistoryListProps) {
  return (
    <section className="rounded-2xl border border-line bg-surface/60 p-5 backdrop-blur-xl xl:p-6">
      <div className="mb-4 flex items-center justify-between px-1">
        <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-muted xl:text-base">
          <ClockIcon className="h-4 w-4 xl:h-5 xl:w-5" />
          Recent runs
        </div>
        <span className="rounded-full border border-line bg-white/[0.02] px-2.5 py-1 font-mono text-xs font-semibold text-faint xl:text-sm">
          {runs.length}
        </span>
      </div>

      {runs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line px-4 py-7 text-center">
          <p className="text-sm font-semibold text-muted xl:text-base">
            No runs yet
          </p>
        </div>
      ) : (
        <ul className="space-y-1">
          {runs.map((run) => {
            const active = activeId === run.id;
            return (
              <li
                key={run.id}
                className={`group flex items-center rounded-xl border transition ${
                  active
                    ? "border-accent/35 bg-accent/[0.08]"
                    : "border-transparent hover:border-line hover:bg-white/[0.025]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpen(run)}
                  disabled={loadingId === run.id}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left disabled:cursor-wait xl:px-4 xl:py-3.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white/[0.03] xl:h-9 xl:w-9">
                    {loadingId === run.id ? (
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/20 border-t-accent" />
                    ) : (
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${statusDot[run.status]}`}
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold text-foreground xl:text-lg">
                      {runTitle(run)}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 truncate text-xs font-medium text-faint xl:text-sm">
                      {run.company ? (
                        <>
                          <span className="truncate text-muted">
                            {run.company}
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      ) : null}
                      <span>{formatShortDate(run.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{statusLabel[run.status]}</span>
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove run ${runTitle(run)}`}
                  onClick={() => onRemove(run.id)}
                  className="mr-1.5 rounded-lg p-1.5 text-faint opacity-0 transition hover:bg-white/5 hover:text-rose-300 focus-visible:opacity-100 group-hover:opacity-100 max-sm:opacity-60"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
