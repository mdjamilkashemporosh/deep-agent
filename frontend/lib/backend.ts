/**
 * Server-only helpers for the Next.js proxy routes.
 * Keeping the API key here means the browser never sees it.
 */
const upstreamBase = (process.env.BACKEND_URL || "http://localhost:3000").replace(/\/+$/, "");

export const backendUrl = (path: string): string => `${upstreamBase}${path}`;

export function upstreamHeaders(extra?: Record<string, string>): Headers {
  const headers = new Headers(extra);
  const apiKey = process.env.BACKEND_API_KEY || process.env.API_KEY;
  if (apiKey) headers.set("x-api-key", apiKey);
  return headers;
}

/** Fetch the backend, turning an unreachable server into a clean 502 response. */
export async function forward(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(backendUrl(path), { cache: "no-store", ...init });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    return Response.json(
      { error: "Backend API is unreachable. Is it running on http://localhost:3000?" },
      { status: 502 },
    );
  }
}

/** Copy an upstream response through without holding it in memory. */
export function passthrough(upstream: Response): Response {
  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") || "application/json",
      "cache-control": "no-store",
    },
  });
}
