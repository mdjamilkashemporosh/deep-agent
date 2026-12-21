import { latestEvaluation } from "../evals/store.js";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "../config/env.js";
import type { AnalysisService } from "../services/analysis-service.js";
import type { EventHub } from "../services/event-hub.js";
import type { JobStore } from "../services/job-store.js";
import { requireApiKey } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/errors.js";
import { analysesRouter } from "./routes/analyses.js";

export interface AppDeps {
  service: AnalysisService;
  hub: EventHub;
  store: JobStore;
}

/** Pure factory: no listening, no globals, so it is easy to test with stub dependencies. */
export function createApp({ service, hub, store }: AppDeps) {
  const app = express();
  app.disable("x-powered-by");

  const origins = env.CORS_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean);
  app.use(helmet());
  if (origins.length) app.use(cors({ origin: origins }));
  app.use(express.json({ limit: "10kb" }));

  // Unauthenticated so load balancers and uptime checks can reach it.
  app.get("/health", async (_req, res) => {
    await store.ping();
    res.json({ status: "ok", activeAnalyses: service.activeCount });
  });

  app.use("/api", requireApiKey(env.API_KEY));
  app.get("/api/evals/latest", async (_req, res) => {
    res.set("Cache-Control", "no-store").json(await latestEvaluation());
  });
  app.use("/api/analyses", analysesRouter({ service, hub }));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
