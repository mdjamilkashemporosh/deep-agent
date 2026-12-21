import type { JobViewStatus } from "./types";

export const statusLabel: Record<JobViewStatus, string> = {
  running: "Running",
  completed: "Completed",
  failed: "Failed",
  interrupted: "Interrupted",
};

export const statusDot: Record<JobViewStatus, string> = {
  running: "bg-yellow-400 animate-pulse",
  completed: "bg-yellow-300",
  failed: "bg-rose-400",
  interrupted: "bg-yellow-500",
};

export const statusBadge: Record<JobViewStatus, string> = {
  running: "border-yellow-400/30 bg-yellow-400/10 text-yellow-200",
  completed: "border-yellow-300/30 bg-yellow-300/10 text-yellow-100",
  failed: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  interrupted: "border-yellow-500/30 bg-yellow-500/10 text-yellow-200",
};

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatClock(at: number): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return "--:--:--";
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return minutes > 0
    ? `${minutes}m ${String(rest).padStart(2, "0")}s`
    : `${rest}s`;
}
