export interface AnalysisRequest {
  company?: string;
  competitors: string[];
  focus?: string;
}

export type JobStatus = "running" | "completed" | "failed";
export type JobViewStatus = JobStatus | "interrupted";

/** Shape returned by `GET /api/analyses/:id`. */
export interface JobView {
  id: string;
  status: JobViewStatus;
  request: AnalysisRequest;
  report?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export type AnalysisEvent =
  | { type: "agent_started"; agent: string }
  | { type: "completed"; report: string }
  | { type: "failed"; error: string };

/** Metadata kept in localStorage so recent runs survive a refresh. */
export interface RunMeta {
  id: string;
  company?: string;
  competitors: string[];
  focus?: string;
  createdAt: string;
  status: JobViewStatus;
}

/** An SSE event with a client-side receipt time for the live trace. */
export type TraceEvent =
  | { type: "agent_started"; agent: string; at: number }
  | { type: "completed"; at: number }
  | { type: "failed"; error: string; at: number };

export type StreamState = "idle" | "connecting" | "live" | "reconnecting";
export type WorkspaceTab = "report" | "activity";
