import { forward, passthrough } from "@/lib/backend";

export async function GET(request: Request) {
  const upstream = await forward("/health", { signal: request.signal });
  return passthrough(upstream);
}
