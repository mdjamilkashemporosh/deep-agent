import { randomUUID } from "node:crypto";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import type { AnalysisRequest, Job, JobView } from "../domain/analysis.js";
import { HttpError } from "../utils/http-error.js";
import { runAnalysis } from "./analysis-runner.js";
import type { EventHub } from "./event-hub.js";
import type { JobStore } from "./job-store.js";

export interface AnalysisServiceDeps {
  checkpointer: BaseCheckpointSaver;
  store: JobStore;
  hub: EventHub;
  maxConcurrent: number;
}

export class AnalysisService {
  private readonly active = new Set<string>();

  constructor(private readonly deps: AnalysisServiceDeps) {}

  async create(request: AnalysisRequest): Promise<Job> {
    this.assertCapacity();
    const now = new Date().toISOString();
    const job: Job = {
      id: randomUUID(),
      status: "running",
      request,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.store.save(job);
    this.launch(job, false);
    return job;
  }

  async resume(id: string): Promise<Job> {
    const job = await this.deps.store.get(id);
    if (!job) throw new HttpError(404, "Analysis not found");
    if (this.active.has(id))
      throw new HttpError(409, "Analysis is already running");
    if (job.status === "completed")
      throw new HttpError(409, "Analysis already completed");
    this.assertCapacity();
    const running = await this.deps.store.update(id, {
      status: "running",
      error: undefined,
    });
    this.launch(running, true);
    return running;
  }

  async get(id: string): Promise<JobView | null> {
    const job = await this.deps.store.get(id);
    if (!job) return null;
    const orphaned = job.status === "running" && !this.active.has(id);
    return orphaned ? { ...job, status: "interrupted" } : job;
  }

  get activeCount(): number {
    return this.active.size;
  }

  private assertCapacity(): void {
    if (this.active.size >= this.deps.maxConcurrent) {
      throw new HttpError(429, "Too many analyses running, try again shortly");
    }
  }

  /** Fire-and-forget: the HTTP request returns immediately, progress goes through the hub. */
  private launch(job: Job, resume: boolean): void {
    const { store, hub, checkpointer } = this.deps;
    this.active.add(job.id);
    hub.open(job.id);

    void (async () => {
      try {
        const report = await runAnalysis({
          request: job.request,
          threadId: job.id,
          checkpointer,
          resume,
          onEvent: (e) => hub.publish(job.id, e),
        });
        await store.update(job.id, { status: "completed", report });
        hub.publish(job.id, { type: "completed", report });
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err);
        console.error(`[analysis ${job.id}]`, error);
        await store
          .update(job.id, { status: "failed", error })
          .catch(() => undefined);
        hub.publish(job.id, { type: "failed", error });
      } finally {
        this.active.delete(job.id);
      }
    })();
  }
}
