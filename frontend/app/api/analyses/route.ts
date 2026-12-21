import { forward, passthrough, upstreamHeaders } from "@/lib/backend";

export async function POST(request: Request) {
  const body = await request.text();
  const upstream = await forward("/api/analyses", {
    method: "POST",
    headers: upstreamHeaders({ "content-type": "application/json" }),
    body,
    signal: request.signal,
  });
  return passthrough(upstream);
}
