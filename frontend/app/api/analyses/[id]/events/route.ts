import { forward, passthrough, upstreamHeaders } from "@/lib/backend";

/** Streams the backend SSE endpoint through Next.js so the API key stays server-side. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const upstream = await forward(`/api/analyses/${encodeURIComponent(id)}/events`, {
    headers: upstreamHeaders({ accept: "text/event-stream" }),
    signal: request.signal,
  });

  if (!upstream.ok || !upstream.body) return passthrough(upstream);

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
