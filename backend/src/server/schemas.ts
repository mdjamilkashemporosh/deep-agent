import { z } from "zod";
import { uniqueNames } from "../utils/slug.js";

export const createAnalysisSchema = z
  .object({
    company: z.string().trim().min(1).max(100).optional(),
    competitors: z.array(z.string().trim().min(1).max(100)).min(2).max(8),
    focus: z.string().trim().max(300).optional(),
  })
  .transform((body) => ({ ...body, competitors: uniqueNames(body.competitors) }))
  .refine((body) => body.competitors.length >= 2, {
    message: "Provide at least two distinct competitors",
    path: ["competitors"],
  });

export const idParamSchema = z.object({ id: z.uuid() });
