import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { HttpError } from "../../utils/http-error.js";

export const notFound: RequestHandler = (_req, _res, next) => next(new HttpError(404, "Route not found"));

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (res.headersSent) return;
  if (err instanceof ZodError) {
    return void res.status(400).json({
      error: "Invalid request",
      details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
  // Malformed JSON bodies surface as errors with a 4xx status from body-parser.
  const status = typeof err?.status === "number" && err.status < 500 ? err.status : 500;
  if (status === 500) console.error("[unhandled]", err);
  res.status(status).json({ error: status === 500 ? "Internal server error" : err.message });
};
