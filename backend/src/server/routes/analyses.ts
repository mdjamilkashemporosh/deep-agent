import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { HttpError } from "../../utils/http-error.js";
import type { AnalysisService } from "../../services/analysis-service.js";
import type { EventHub } from "../../services/event-hub.js";
import { createAnalysisSchema, idParamSchema } from "../schemas.js";
import { openSse } from "../sse.js";

interface Deps {
  service: AnalysisService;
  hub: EventHub;
}

// Each POST triggers many paid LLM and search calls, so limit creation harder than reads.
const createLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many requests" },
});

export function analysesRouter({ service, hub }: Deps): Router {
  const router = Router();

  router.post("/", createLimiter, async (req, res) => {
    const request = createAnalysisSchema.parse(req.body);
    const job = await service.create(request);
    res
      .status(202)
      .location(`/api/analyses/${job.id}`)
      .json({ id: job.id, status: job.status, links: links(job.id) });
  });

  router.get("/:id", async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const job = await service.get(id);
    if (!job) throw new HttpError(404, "Analysis not found");
    res.json(job);
  });

  router.post("/:id/resume", createLimiter, async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const job = await service.resume(id);
    res
      .status(202)
      .json({ id: job.id, status: job.status, links: links(job.id) });
  });

  router.get("/:id/events", async (req, res) => {
    const { id } = idParamSchema.parse(req.params);
    const job = await service.get(id);
    if (!job) throw new HttpError(404, "Analysis not found");

    const sse = openSse(res);

    // Already finished (or restarted since): answer from the stored record.
    if (job.status === "completed") return sse.send({ type: "completed", report: job.report ?? "" });
    if (job.status === "failed")
      return sse.send({ type: "failed", error: job.error ?? "Unknown error" });
    if (job.status === "interrupted") {
      return sse.send({
        type: "failed",
        error: "Interrupted. POST /resume to continue.",
      });
    }

    const unsubscribe = hub.subscribe(id, (event) => sse.send(event));
    if (!unsubscribe) return sse.close();
    sse.onClientClose(unsubscribe);
  });

  return router;
}

const links = (id: string) => ({
  self: `/api/analyses/${id}`,
  events: `/api/analyses/${id}/events`,
  resume: `/api/analyses/${id}/resume`,
});
