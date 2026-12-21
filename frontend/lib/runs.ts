import type { JobViewStatus, RunMeta } from "./types";

const STORAGE_KEY = "deep-agent:runs:v1";
const MAX_RUNS = 12;
const EMPTY_RUNS: RunMeta[] = [];

const isStatus = (value: unknown): value is JobViewStatus =>
  value === "running" ||
  value === "completed" ||
  value === "failed" ||
  value === "interrupted";

function isRunMeta(value: unknown): value is RunMeta {
  if (!value || typeof value !== "object") return false;
  const run = value as Record<string, unknown>;
  return (
    typeof run.id === "string" &&
    typeof run.createdAt === "string" &&
    Array.isArray(run.competitors) &&
    run.competitors.every((c) => typeof c === "string") &&
    isStatus(run.status)
  );
}

function loadRuns(): RunMeta[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isRunMeta).slice(0, MAX_RUNS);
  } catch {
    return [];
  }
}

/* Small external store so history stays in sync across the app without effects. */
let cachedRuns: RunMeta[] | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function commit(next: RunMeta[]): RunMeta[] {
  const trimmed = next.slice(0, MAX_RUNS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Storage can be full or blocked in private mode; history is best-effort.
  }
  cachedRuns = trimmed;
  emit();
  return trimmed;
}

export function getRunsSnapshot(): RunMeta[] {
  if (typeof window === "undefined") return EMPTY_RUNS;
  if (cachedRuns === null) cachedRuns = loadRuns();
  return cachedRuns;
}

export function getServerRunsSnapshot(): RunMeta[] {
  return EMPTY_RUNS;
}

export function subscribeRuns(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cachedRuns = null;
    emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function upsertRun(run: RunMeta): RunMeta[] {
  const rest = getRunsSnapshot().filter((item) => item.id !== run.id);
  return commit([run, ...rest]);
}

export function patchRun(
  id: string,
  patch: Partial<Omit<RunMeta, "id">>,
): RunMeta[] {
  return commit(
    getRunsSnapshot().map((run) =>
      run.id === id ? { ...run, ...patch } : run,
    ),
  );
}

export function removeRun(id: string): RunMeta[] {
  return commit(getRunsSnapshot().filter((run) => run.id !== id));
}
