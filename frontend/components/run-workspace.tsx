"use client";

import {
  formatClock,
  formatElapsed,
  formatShortDate,
  statusBadge,
  statusDot,
  statusLabel,
} from "@/lib/format";
import { researcherNameFor } from "@/lib/slug";
import type {
  JobView,
  JobViewStatus,
  StreamState,
  TraceEvent,
  WorkspaceTab,
} from "@/lib/types";
import {
  AlertTriangleIcon,
  CheckIcon,
  ClockIcon,
  GlobeIcon,
  LayersIcon,
  RefreshIcon,
  TerminalIcon,
} from "./icons";
import { ReportView } from "./report-view";

interface RunWorkspaceProps {
  job: JobView;
  events: TraceEvent[];
  streamState: StreamState;
  tab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  onResume: () => void;
  resuming: boolean;
  elapsedSeconds: number | null;
}

type NodeState = "done" | "active" | "pending" | "stopped";

const nodeStyles: Record<NodeState, string> = {
  done: "border-yellow-300/25 bg-yellow-300/[0.05]",
  active: "node-active border-accent/45 bg-accent/[0.09]",
  pending: "border-dashed border-line bg-white/[0.015]",
  stopped: "border-line-strong bg-white/[0.03]",
};

function StatusBadge({ status }: { status: JobViewStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold xl:px-3.5 xl:py-2 xl:text-sm ${statusBadge[status]}`}
    >
      <span className={`h-2 w-2 rounded-full ${statusDot[status]}`} />
      {statusLabel[status]}
    </span>
  );
}

function StreamChip({ state }: { state: StreamState }) {
  if (state === "idle") return null;
  const meta =
    state === "live"
      ? { label: "Live", dot: "bg-yellow-300 animate-pulse" }
      : state === "reconnecting"
        ? { label: "Reconnecting", dot: "bg-yellow-500 animate-pulse" }
        : { label: "Connecting", dot: "bg-yellow-400/70 animate-pulse" };

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/[0.02] px-3 py-1.5 text-xs font-semibold text-muted xl:text-sm">
      <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

function NodeStatus({
  state,
  activeLabel,
}: {
  state: NodeState;
  activeLabel: string;
}) {
  const label =
    state === "done"
      ? "Completed"
      : state === "active"
        ? activeLabel
        : state === "pending"
          ? "Queued"
          : "Stopped";
  const tone =
    state === "done"
      ? "text-yellow-200"
      : state === "active"
        ? "text-yellow-200"
        : "text-faint";

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold xl:text-sm ${tone}`}
    >
      {state === "done" ? (
        <CheckIcon className="h-4 w-4" />
      ) : (
        <span
          className={`h-2 w-2 rounded-full ${
            state === "active"
              ? "animate-pulse bg-yellow-300"
              : "bg-current opacity-70"
          }`}
        />
      )}
      {label}
    </span>
  );
}

function OrchestratorNode({ state }: { state: NodeState }) {
  return (
    <div
      className={`rounded-2xl border p-5 transition xl:p-6 ${nodeStyles[state]}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent xl:h-12 xl:w-12">
            <LayersIcon className="h-5 w-5 xl:h-6 xl:w-6" />
          </div>
          <p className="text-base font-bold text-foreground xl:text-xl">
            Orchestrator
          </p>
        </div>
        <NodeStatus state={state} activeLabel="Working" />
      </div>
    </div>
  );
}

function ResearcherNode({ label, state }: { label: string; state: NodeState }) {
  const active = state === "active";
  return (
    <div
      className={`rounded-2xl border p-4 transition xl:p-5 ${nodeStyles[state]}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border xl:h-10 xl:w-10 ${
              active
                ? "border-accent/30 bg-accent/10 text-yellow-200"
                : state === "done"
                  ? "border-yellow-300/20 bg-yellow-300/[0.06] text-yellow-200"
                  : "border-line bg-white/[0.03] text-muted"
            }`}
          >
            <GlobeIcon className="h-4 w-4 xl:h-5 xl:w-5" />
          </div>
          <p className="truncate text-base font-bold text-foreground xl:text-lg">
            {label}
          </p>
        </div>
        <NodeStatus state={state} activeLabel="Researching" />
      </div>
    </div>
  );
}

function RunHeader({ job }: { job: JobView }) {
  return (
    <header className="relative overflow-hidden rounded-2xl border border-line bg-surface/70 px-5 py-4 backdrop-blur-xl sm:px-6 xl:px-8 xl:py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-yellow-400/10 blur-3xl"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusBadge status={job.status} />
          {job.request.company ? (
            <span className="text-sm font-semibold text-foreground xl:text-base">
              {job.request.company}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-faint xl:text-sm">
            <ClockIcon className="h-4 w-4" />
            {formatShortDate(job.createdAt)}
          </span>
        </div>

        {job.request.focus ? (
          <div className="inline-flex max-w-full items-start gap-1.5 rounded-lg border border-line bg-white/[0.025] px-3 py-1.5 text-xs font-medium leading-5 xl:text-sm">
            <span className="shrink-0 font-semibold uppercase tracking-[0.1em] text-faint">
              Focus
            </span>
            <span className="break-words text-foreground/80">
              {job.request.focus}
            </span>
          </div>
        ) : null}
      </div>

      <h1 className="relative mt-3 text-xl font-extrabold leading-tight tracking-tight text-white sm:text-2xl xl:text-3xl">
        {job.request.competitors.join(" vs ")}
      </h1>
    </header>
  );
}

function StatusNotice({
  job,
  resuming,
  onResume,
}: {
  job: JobView;
  resuming: boolean;
  onResume: () => void;
}) {
  const interrupted = job.status === "interrupted";
  const title = interrupted ? "Run was interrupted" : "Run failed";
  const detail = interrupted
    ? "The server restarted or stopped while this analysis was in progress."
    : job.error || "The agent finished without producing a report.";

  return (
    <div
      role="alert"
      className={`rounded-2xl border p-5 xl:p-7 ${
        interrupted
          ? "border-yellow-400/25 bg-yellow-400/[0.05]"
          : "border-rose-400/25 bg-rose-400/[0.05]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border xl:h-12 xl:w-12 ${
              interrupted
                ? "border-yellow-400/25 bg-yellow-400/10 text-yellow-200"
                : "border-rose-400/25 bg-rose-400/10 text-rose-200"
            }`}
          >
            <AlertTriangleIcon className="h-5 w-5 xl:h-6 xl:w-6" />
          </div>
          <div className="min-w-0">
            <p
              className={`text-base font-bold xl:text-lg ${interrupted ? "text-yellow-100" : "text-rose-100"}`}
            >
              {title}
            </p>
            <p
              className={`mt-1.5 break-words text-sm font-medium leading-6 xl:text-base xl:leading-7 ${
                interrupted ? "text-yellow-100/75" : "text-rose-100/75"
              }`}
            >
              {detail}
            </p>
            <p className="mt-2 text-xs font-medium leading-5 text-muted xl:text-sm xl:leading-6">
              Resume continues from the last Redis checkpoint.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onResume}
          disabled={resuming}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line bg-white/[0.06] px-4 text-sm font-bold text-foreground transition hover:border-accent/50 hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-60 xl:h-12 xl:px-5 xl:text-base"
        >
          {resuming ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/25 border-t-white" />
          ) : (
            <RefreshIcon className="h-4 w-4" />
          )}
          {resuming ? "Resuming…" : "Resume run"}
        </button>
      </div>
    </div>
  );
}

function ActivityPanel({
  job,
  events,
  streamState,
  elapsedSeconds,
}: {
  job: JobView;
  events: TraceEvent[];
  streamState: StreamState;
  elapsedSeconds: number | null;
}) {
  const isRunning = job.status === "running";
  const startedAgents = new Set(
    events.flatMap((event) =>
      event.type === "agent_started" ? [event.agent] : [],
    ),
  );

  const researchers = job.request.competitors.map((competitor) => ({
    label: competitor,
    agent: researcherNameFor(competitor),
  }));
  const knownAgents = new Set([
    "orchestrator",
    ...researchers.map((item) => item.agent),
  ]);
  const extraAgents = [...startedAgents]
    .filter((agent) => !knownAgents.has(agent))
    .map((agent) => ({ label: agent, agent }));

  const stateFor = (agent: string, started: boolean): NodeState => {
    if (job.status === "completed") return "done";
    if (started) return isRunning ? "active" : "stopped";
    return "pending";
  };

  const orchestratorStarted =
    startedAgents.has("orchestrator") ||
    events.length > 0 ||
    job.status === "completed";
  const orchestratorState: NodeState = stateFor(
    "orchestrator",
    orchestratorStarted,
  );

  return (
    <section className="animate-fade-up overflow-hidden rounded-2xl border border-line bg-surface/70 backdrop-blur-xl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-5 sm:px-6 xl:px-8 xl:py-6">
        <p className="text-base font-bold tracking-tight text-foreground xl:text-xl">
          Agent swarm
        </p>
        {isRunning ? <StreamChip state={streamState} /> : null}
      </header>

      {isRunning ? (
        <div className="border-b border-line px-5 py-4 sm:px-6 xl:px-8">
          <div className="flex items-center justify-between gap-3 text-sm font-medium text-muted xl:text-base">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-yellow-300" />
              Research in progress
            </span>
            <span className="font-mono text-xs text-faint xl:text-sm">
              {formatElapsed(elapsedSeconds ?? 0)}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.05] xl:h-2">
            <div className="indeterminate-bar h-full w-1/3 rounded-full bg-gradient-to-r from-yellow-500 via-yellow-300 to-yellow-200" />
          </div>
        </div>
      ) : null}

      <div className="space-y-5 p-5 sm:p-6 xl:space-y-6 xl:p-8">
        <div>
          <OrchestratorNode state={orchestratorState} />

          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {researchers.map((researcher) => (
              <ResearcherNode
                key={researcher.agent}
                label={researcher.label}
                state={stateFor(
                  researcher.agent,
                  startedAgents.has(researcher.agent),
                )}
              />
            ))}
            {extraAgents.map((agent) => (
              <ResearcherNode
                key={`extra-${agent.agent}`}
                label={agent.label}
                state={stateFor(agent.agent, true)}
              />
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-line bg-[#070b14]/70">
          <div className="flex items-center justify-between border-b border-line px-4 py-3 xl:px-5 xl:py-3.5">
            <span className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-muted xl:text-sm">
              <TerminalIcon className="h-4 w-4 text-accent" />
              Agent trace
            </span>
            <span className="font-mono text-xs font-semibold text-faint xl:text-sm">
              {events.length} events
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto px-2 py-2 font-mono text-xs font-medium leading-5 xl:max-h-96 xl:px-3 xl:text-sm xl:leading-6">
            {events.length === 0 ? (
              <p className="px-3 py-5 text-center font-sans text-sm font-medium text-muted xl:text-base">
                {job.status === "completed"
                  ? "This run finished before the view connected, so no live trace was captured."
                  : isRunning
                    ? "Waiting for the first agent to start…"
                    : "No trace events were recorded before the run stopped."}
              </p>
            ) : (
              events.map((event, index) => {
                const detail =
                  event.type === "agent_started"
                    ? event.agent
                    : event.type === "completed"
                      ? "report ready"
                      : event.error;
                const detailColor =
                  event.type === "agent_started"
                    ? "text-yellow-200"
                    : event.type === "completed"
                      ? "text-yellow-100"
                      : "text-rose-300";
                const dotColor =
                  event.type === "agent_started"
                    ? "bg-yellow-300"
                    : event.type === "completed"
                      ? "bg-yellow-400"
                      : "bg-rose-400";

                return (
                  <div
                    key={`${event.type}-${index}-${event.at}`}
                    className="flex items-start gap-3 rounded-lg px-2 py-2 transition hover:bg-white/[0.02]"
                  >
                    <span className="w-20 shrink-0 pt-0.5 text-faint">
                      {formatClock(event.at)}
                    </span>
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotColor}`}
                    />
                    <span className="shrink-0 text-slate-400">
                      {event.type}
                    </span>
                    <span className={`min-w-0 break-words ${detailColor}`}>
                      {detail}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Tabs({
  tab,
  onChange,
  eventCount,
}: {
  tab: WorkspaceTab;
  onChange: (tab: WorkspaceTab) => void;
  eventCount: number;
}) {
  const base =
    "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition xl:px-4 xl:py-2.5 xl:text-base";
  return (
    <div className="flex w-fit items-center gap-1 rounded-xl border border-line bg-surface/60 p-1 backdrop-blur-xl">
      <button
        type="button"
        onClick={() => onChange("report")}
        className={`${base} ${
          tab === "report"
            ? "bg-white/[0.08] text-foreground shadow-sm"
            : "text-muted hover:text-foreground"
        }`}
      >
        Report
      </button>
      <button
        type="button"
        onClick={() => onChange("activity")}
        className={`${base} ${
          tab === "activity"
            ? "bg-white/[0.08] text-foreground shadow-sm"
            : "text-muted hover:text-foreground"
        }`}
      >
        Activity
        <span className="rounded-full border border-line bg-white/[0.03] px-2 py-0.5 font-mono text-xs font-semibold text-faint xl:text-sm">
          {eventCount}
        </span>
      </button>
    </div>
  );
}

export function RunWorkspace({
  job,
  events,
  streamState,
  tab,
  onTabChange,
  onResume,
  resuming,
  elapsedSeconds,
}: RunWorkspaceProps) {
  const halted = job.status === "failed" || job.status === "interrupted";
  return (
    <div className="space-y-4">
      <RunHeader job={job} />
      {halted ? (
        <StatusNotice job={job} resuming={resuming} onResume={onResume} />
      ) : null}
      {job.status === "completed" ? (
        <>
          <Tabs tab={tab} onChange={onTabChange} eventCount={events.length} />
          {tab === "report" ? (
            <ReportView job={job} />
          ) : (
            <ActivityPanel
              job={job}
              events={events}
              streamState={streamState}
              elapsedSeconds={null}
            />
          )}
        </>
      ) : (
        <ActivityPanel
          job={job}
          events={events}
          streamState={streamState}
          elapsedSeconds={elapsedSeconds}
        />
      )}
    </div>
  );
}
