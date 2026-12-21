import { forward, passthrough, upstreamHeaders } from "@/lib/backend";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const upstream = await forward(`/api/analyses/${encodeURIComponent(id)}/resume`, {
    method: "POST",
    headers: upstreamHeaders(),
    signal: request.signal,
  });
  return passthrough(upstream);
}
