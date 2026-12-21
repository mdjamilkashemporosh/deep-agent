import { env } from "./config/env.js";
import { createRedisCheckpointer } from "./infra/checkpointer.js";
import { createRedisClient } from "./infra/redis-client.js";
import { createApp } from "./server/app.js";
import { AnalysisService } from "./services/analysis-service.js";
import { EventHub } from "./services/event-hub.js";
import { JobStore } from "./services/job-store.js";

async function bootstrap() {
  const [checkpointer, redis] = await Promise.all([createRedisCheckpointer(), createRedisClient()]);

  const store = new JobStore(redis);
  const hub = new EventHub();
  const service = new AnalysisService({
    checkpointer,
    store,
    hub,
    maxConcurrent: env.MAX_CONCURRENT_ANALYSES,
  });

  const server = createApp({ service, hub, store }).listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
    if (!env.API_KEY) console.warn("API_KEY is not set: /api is open. Set it before exposing this server.");
  });

  // Runs interrupted by a shutdown keep their Redis checkpoint, so POST /:id/resume can continue them.
  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await Promise.allSettled([checkpointer.end(), redis.quit()]);
      process.exit(0);
    });
    server.closeAllConnections();
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
