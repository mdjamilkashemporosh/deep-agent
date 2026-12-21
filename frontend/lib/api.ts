import type { AnalysisRequest, JobView } from "./types";

export interface ApiErrorDetail {
  path?: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly details: ApiErrorDetail[];

  constructor(message: string, status: number, details: ApiErrorDetail[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

async function parseError(response: Response): Promise<ApiError> {
  let message = `Request failed (${response.status})`;
  let details: ApiErrorDetail[] = [];

  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object") {
      const record = body as Record<string, unknown>;
      if (typeof record.error === "string") message = record.error;
      if (Array.isArray(record.details)) {
        details = record.details
          .filter(
            (item): item is Record<string, unknown> =>
              Boolean(item) && typeof item === "object",
          )
          .map((item) => ({
            path: typeof item.path === "string" ? item.path : undefined,
            message:
              typeof item.message === "string" ? item.message : "Invalid value",
          }));
      }
    }
  } catch {
    // Non-JSON error bodies fall back to the status-based message.
  }

  if (response.status === 401)
    message = "Unauthorized — check BACKEND_API_KEY in the frontend env.";
  return new ApiError(message, response.status, details);
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.details.length
      ? `${error.message}: ${error.details.map((detail) => detail.message).join("; ")}`
      : error.message;
  }
  if (error instanceof TypeError)
    return "Network error — is the app server reachable?";
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export async function startAnalysis(
  request: AnalysisRequest,
): Promise<{ id: string; status: string }> {
  const response = await fetch("/api/analyses", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as { id: string; status: string };
}

export async function getJob(id: string): Promise<JobView> {
  const response = await fetch(`/api/analyses/${encodeURIComponent(id)}`, {
    cache: "no-store",
  });
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as JobView;
}

export async function resumeAnalysis(
  id: string,
): Promise<{ id: string; status: string }> {
  const response = await fetch(
    `/api/analyses/${encodeURIComponent(id)}/resume`,
    {
      method: "POST",
    },
  );
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as { id: string; status: string };
}

export interface HealthResponse {
  status: string;
  activeAnalyses?: number;
}

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch("/api/health", { cache: "no-store", signal });
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as HealthResponse;
}
