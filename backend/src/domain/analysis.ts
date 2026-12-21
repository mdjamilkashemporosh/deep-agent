export interface AnalysisRequest {
  company?: string;
  competitors: string[];
  focus?: string;
}

export type JobStatus = "running" | "completed" | "failed";

export interface Job {
  id: string;
  status: JobStatus;
  request: AnalysisRequest;
  report?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

/** Job as returned by the API; `interrupted` = marked running but no worker owns it (e.g. server restart). */
export type JobView = Omit<Job, "status"> & {
  status: JobStatus | "interrupted";
};

export type AnalysisEvent =
  | { type: "agent_started"; agent: string }
  | { type: "completed"; report: string }
  | { type: "failed"; error: string };

export const isTerminalEvent = (e: AnalysisEvent): boolean =>
  e.type === "completed" || e.type === "failed";
