import { EventEmitter } from "node:events";
import { isTerminalEvent, type AnalysisEvent } from "../domain/analysis.js";

interface Channel {
  buffer: AnalysisEvent[];
  emitter: EventEmitter;
}

/**
 * In-process pub/sub with replay, so an SSE client that connects late still sees earlier events.
 * Single-instance only; swap for Redis pub/sub if you scale to several API instances.
 */
export class EventHub {
  private readonly channels = new Map<string, Channel>();

  open(id: string): void {
    this.channels.set(id, { buffer: [], emitter: new EventEmitter() });
  }

  publish(id: string, event: AnalysisEvent): void {
    const channel = this.channels.get(id);
    if (!channel) return;
    channel.buffer.push(event);
    channel.emitter.emit("event", event);
    // Keep the buffer briefly after the end so late subscribers can still replay it.
    if (isTerminalEvent(event)) setTimeout(() => this.channels.delete(id), 60_000).unref();
  }

  /** Replays buffered events, then streams new ones. Returns `null` if the job has no live channel. */
  subscribe(id: string, listener: (e: AnalysisEvent) => void): (() => void) | null {
    const channel = this.channels.get(id);
    if (!channel) return null;
    channel.buffer.forEach(listener);
    channel.emitter.on("event", listener);
    return () => channel.emitter.off("event", listener);
  }
}
