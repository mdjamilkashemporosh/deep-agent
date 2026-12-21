import { forward, passthrough, upstreamHeaders } from "@/lib/backend";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const upstream = await forward(`/api/analyses/${encodeURIComponent(id)}`, {
    headers: upstreamHeaders(),
    signal: request.signal,
  });
  return passthrough(upstream);
}
