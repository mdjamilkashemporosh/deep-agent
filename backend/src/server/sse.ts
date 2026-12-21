import type { Response } from "express";
import { isTerminalEvent, type AnalysisEvent } from "../domain/analysis.js";

/** Opens a Server-Sent Events response and returns helpers to send events and clean up. */
export function openSse(res: Response) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // stop nginx from buffering the stream
  });
  res.write(": connected\n\n");

  // Comment lines keep proxies and load balancers from closing an idle stream.
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 15_000);

  return {
    send(event: AnalysisEvent) {
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      if (isTerminalEvent(event)) this.close();
    },
    close() {
      clearInterval(heartbeat);
      res.end();
    },
    onClientClose(cb: () => void) {
      res.on("close", () => {
        clearInterval(heartbeat);
        cb();
      });
    },
  };
}
