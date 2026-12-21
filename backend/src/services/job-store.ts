import { env } from "../config/env.js";
import type { Job } from "../domain/analysis.js";
import type { RedisClient } from "../infra/redis-client.js";

const TTL_SECONDS = env.CHECKPOINT_TTL_MINUTES * 60;
const keyFor = (id: string) => `analysis:job:${id}`;

/** Job metadata (request, status, report) next to the agent checkpoints in Redis. */
export class JobStore {
  constructor(private readonly redis: RedisClient) {}

  async save(job: Job): Promise<void> {
    await this.redis.set(keyFor(job.id), JSON.stringify(job), { EX: TTL_SECONDS });
  }

  async get(id: string): Promise<Job | null> {
    const raw = await this.redis.get(keyFor(id));
    return raw ? (JSON.parse(raw) as Job) : null;
  }

  async update(id: string, patch: Partial<Omit<Job, "id" | "createdAt">>): Promise<Job> {
    const job = await this.get(id);
    if (!job) throw new Error(`Job ${id} not found`);
    const next: Job = { ...job, ...patch, updatedAt: new Date().toISOString() };
    await this.save(next);
    return next;
  }

  async ping(): Promise<void> {
    await this.redis.ping();
  }
}
