import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { HttpError } from "../../utils/http-error.js";

const safeEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
};

/** No-op when no key is configured (local dev). */
export const requireApiKey = (apiKey?: string): RequestHandler => (req, _res, next) => {
  if (!apiKey) return next();
  const provided = req.header("x-api-key");
  if (!provided || !safeEqual(provided, apiKey)) throw new HttpError(401, "Invalid or missing API key");
  next();
};
