"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ApiError,
  errorMessage,
  getHealth,
  getJob,
  resumeAnalysis,
  startAnalysis,
} from "@/lib/api";
import {
  getRunsSnapshot,
  getServerRunsSnapshot,
  patchRun,
  removeRun,
  subscribeRuns,
  upsertRun,
} from "@/lib/runs";
import type {
  AnalysisEvent,
  AnalysisRequest,
  JobView,
  RunMeta,
  StreamState,
  TraceEvent,
  WorkspaceTab,
} from "@/lib/types";
import { Composer } from "./composer";
import { EmptyState } from "./empty-state";
import { HistoryList } from "./history-list";
import { RunWorkspace } from "./run-workspace";
import { AlertTriangleIcon, SparklesIcon, XIcon } from "./icons";

interface HealthState {
  state: "checking" | "online" | "offline";
}

function HealthPill({ health }: { health: HealthState }) {
  const online = health.state === "online";
  const checking = health.state === "checking";

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold xl:text-sm ${
        online
          ? "border-yellow-400/25 bg-yellow-400/[0.07] text-yellow-200"
          : checking
            ? "border-yellow-400/20 bg-yellow-400/[0.05] text-yellow-200/80"
            : "border-rose-400/25 bg-rose-400/[0.07] text-rose-200"
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          online
            ? "animate-pulse bg-yellow-400"
            : checking
              ? "animate-pulse bg-yellow-300"
              : "bg-rose-400"
        }`}
      />
      <span>
        {online ? "API online" : checking ? "Checking API" : "API offline"}
      </span>
    </div>
  );
}

export function AnalysisConsole() {
  const [health, setHealth] = useState<HealthState>({ state: "checking" });
  const runs = useSyncExternalStore(
    subscribeRuns,
    getRunsSnapshot,
    getServerRunsSnapshot,
  );
  const [job, setJob] = useState<JobView | null>(null);
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [streamState, setStreamState] = useState<StreamState>("idle");
  const [tab, setTab] = useState<WorkspaceTab>("report");
  const [notice, setNotice] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [resuming, setResuming] = useState(false);
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  const sourceRef = useRef<EventSource | null>(null);

  /* ---------------- health polling ---------------- */

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const check = async () => {
      try {
        await getHealth(controller.signal);
        if (!cancelled) setHealth({ state: "online" });
      } catch {
        if (!cancelled) setHealth({ state: "offline" });
      }
    };

    void check();
    const timer = window.setInterval(() => void check(), 20_000);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  /* ---------------- SSE stream ---------------- */

  const openStream = useCallback((id: string) => {
    sourceRef.current?.close();
    setEvents([]);
    setStreamState("connecting");

    const source = new EventSource(
      `/api/analyses/${encodeURIComponent(id)}/events`,
    );
    sourceRef.current = source;

    const close = () => {
      source.close();
      if (sourceRef.current === source) sourceRef.current = null;
    };

    source.onopen = () => {
      if (sourceRef.current === source) setStreamState("live");
    };

    source.addEventListener("agent_started", (event) => {
      if (sourceRef.current !== source) return;
      try {
        const payload = JSON.parse(
          (event as MessageEvent<string>).data,
        ) as AnalysisEvent;
        if (payload.type === "agent_started") {
          setEvents((prev) => [
            ...prev,
            { type: "agent_started", agent: payload.agent, at: Date.now() },
          ]);
          setStreamState("live");
        }
      } catch {
        // Ignore malformed events; the next one will still be processed.
      }
    });

    source.addEventListener("completed", (event) => {
      if (sourceRef.current !== source) return;
      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as {
          report?: string;
        };
        const report = typeof payload.report === "string" ? payload.report : "";
        setJob((prev) =>
          prev && prev.id === id
            ? {
                ...prev,
                status: "completed",
                report,
                error: undefined,
                updatedAt: new Date().toISOString(),
              }
            : prev,
        );
        setEvents((prev) => [...prev, { type: "completed", at: Date.now() }]);
        patchRun(id, { status: "completed" });
        setTab("report");
        setRunStartedAt(null);
      } catch {
        // Ignore malformed payloads; reopening the run reloads its saved report.
      }
      setStreamState("idle");
      close();
    });

    source.addEventListener("failed", (event) => {
      if (sourceRef.current !== source) return;
      let message = "Unknown error";
      try {
        const payload = JSON.parse((event as MessageEvent<string>).data) as {
          error?: string;
        };
        if (typeof payload.error === "string" && payload.error)
          message = payload.error;
      } catch {
        // Keep the default message.
      }
      const status = /^interrupted/i.test(message) ? "interrupted" : "failed";
      setJob((prev) =>
        prev && prev.id === id
          ? {
              ...prev,
              status,
              error: status === "failed" ? message : undefined,
              updatedAt: new Date().toISOString(),
            }
          : prev,
      );
      setEvents((prev) => [
        ...prev,
        { type: "failed", error: message, at: Date.now() },
      ]);
      patchRun(id, { status });
      setRunStartedAt(null);
      setStreamState("idle");
      close();
    });

    source.onerror = () => {
      if (sourceRef.current === source) setStreamState("reconnecting");
    };
  }, []);

  useEffect(() => {
    return () => {
      sourceRef.current?.close();
      sourceRef.current = null;
    };
  }, []);

  /* ---------------- elapsed timer ---------------- */

  const jobStatus = job?.status;
  useEffect(() => {
    if (jobStatus !== "running" || !runStartedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [jobStatus, runStartedAt]);

  const elapsedSeconds =
    job && job.status === "running" && runStartedAt
      ? Math.max(
          0,
          Math.floor(
            ((now && now >= runStartedAt ? now : runStartedAt) - runStartedAt) /
              1000,
          ),
        )
      : null;

  /* ---------------- actions ---------------- */

  const handleStart = async (request: AnalysisRequest) => {
    setNotice(null);
    const created = await startAnalysis(request);
    const nowIso = new Date().toISOString();

    const nextJob: JobView = {
      id: created.id,
      status: "running",
      request,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const meta: RunMeta = {
      id: created.id,
      company: request.company,
      competitors: request.competitors,
      focus: request.focus,
      createdAt: nowIso,
      status: "running",
    };

    upsertRun(meta);
    setJob(nextJob);
    setTab("activity");
    setRunStartedAt(Date.now());
    openStream(created.id);
  };

  const handleOpenRun = async (run: RunMeta) => {
    if (loadingId) return;
    setNotice(null);
    setLoadingId(run.id);

    try {
      const fetched = await getJob(run.id);
      sourceRef.current?.close();
      sourceRef.current = null;
      setStreamState("idle");
      setEvents([]);
      setJob(fetched);
      setTab(fetched.status === "completed" ? "report" : "activity");
      if (fetched.status === "running") {
        setRunStartedAt(Date.now());
        openStream(fetched.id);
      } else {
        setRunStartedAt(null);
      }
      patchRun(fetched.id, { status: fetched.status });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setNotice("That run is no longer available — it may have expired.");
      } else {
        setNotice(errorMessage(error));
      }
    } finally {
      setLoadingId(null);
    }
  };

  const handleResume = async () => {
    if (!job || resuming) return;
    setNotice(null);
    setResuming(true);

    try {
      await resumeAnalysis(job.id);
      setJob((prev) =>
        prev
          ? {
              ...prev,
              status: "running",
              error: undefined,
              updatedAt: new Date().toISOString(),
            }
          : prev,
      );
      setTab("activity");
      setRunStartedAt(Date.now());
      patchRun(job.id, { status: "running" });
      openStream(job.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        // Already running or completed; refresh the source of truth.
        try {
          const fresh = await getJob(job.id);
          setJob(fresh);
          setTab(fresh.status === "completed" ? "report" : "activity");
          patchRun(fresh.id, { status: fresh.status });
          if (fresh.status === "running") {
            setRunStartedAt(Date.now());
            openStream(fresh.id);
          }
        } catch (refreshError) {
          setNotice(errorMessage(refreshError));
        }
      } else {
        setNotice(errorMessage(error));
      }
    } finally {
      setResuming(false);
    }
  };

  const handleRemove = (id: string) => {
    removeRun(id);
  };

  /* ---------------- render ---------------- */

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      <div
        aria-hidden="true"
        className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[560px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-44 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-yellow-400/[0.11] blur-[130px]"
      />

      <header className="sticky top-0 z-30 border-b border-line/70 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1800px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 xl:px-10 2xl:max-w-[2100px] 2xl:px-12">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-yellow-300 via-yellow-400 to-yellow-500 text-zinc-950 shadow-[0_10px_26px_-10px_rgba(250,204,21,0.65)] xl:h-11 xl:w-11">
              <SparklesIcon className="h-5 w-5 xl:h-6 xl:w-6" />
            </div>
            <span className="text-lg font-bold tracking-tight text-foreground xl:text-xl">
              DeepAgent
            </span>
          </div>
          <div className="flex items-center gap-4">
            <Link className="text-sm font-semibold text-accent hover:underline" href="/evals" prefetch={false}>Evals</Link>
            <div className="hidden sm:block"><HealthPill health={health} /></div>
          </div>
        </div>
      </header>

      <main className="relative mx-auto grid w-full max-w-[1800px] flex-1 gap-5 px-4 pb-10 pt-5 sm:px-6 lg:grid-cols-[minmax(320px,380px)_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:pt-6 xl:grid-cols-[420px_minmax(0,1fr)] xl:gap-8 xl:px-10 xl:pt-8 2xl:max-w-[2100px] 2xl:grid-cols-[500px_minmax(0,1fr)] 2xl:gap-10 2xl:px-12">
        <aside className="flex flex-col gap-5 xl:gap-6">
          <Composer onStart={handleStart} />
          <HistoryList
            runs={runs}
            activeId={job?.id ?? null}
            loadingId={loadingId}
            onOpen={handleOpenRun}
            onRemove={handleRemove}
          />
        </aside>

        <section className="min-w-0">
          {notice ? (
            <div
              role="alert"
              className="mb-4 flex animate-fade-up items-start justify-between gap-3 rounded-xl border border-rose-400/25 bg-rose-400/[0.07] px-4 py-3.5 text-sm font-medium leading-6 text-rose-200"
            >
              <span className="flex items-start gap-2">
                <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="break-words">{notice}</span>
              </span>
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => setNotice(null)}
                className="rounded-md p-0.5 text-rose-200/70 transition hover:bg-white/10 hover:text-rose-100"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {job ? (
            <RunWorkspace
              job={job}
              events={events}
              streamState={streamState}
              tab={tab}
              onTabChange={setTab}
              onResume={handleResume}
              resuming={resuming}
              elapsedSeconds={elapsedSeconds}
            />
          ) : (
            <EmptyState />
          )}
        </section>
      </main>
    </div>
  );
}
