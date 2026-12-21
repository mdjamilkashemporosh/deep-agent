import { z } from "zod";

/**
 * The ONLY thing a researcher hands back. A small, bounded schema is what
 * enforces context isolation: raw pages can't leak through it.
 */
export const competitorProfileSchema = z.object({
  competitor: z.string().describe("Competitor name"),
  positioning: z.string().describe("How they position themselves, max 2 sentences"),
  targetCustomers: z.string().describe("Who they sell to, max 1 sentence"),
  keyFeatures: z.array(z.string()).max(6).describe("Most important capabilities"),
  pricing: z.string().describe("Pricing model and notable tiers; say 'not public' if unknown"),
  strengths: z.array(z.string()).max(4),
  weaknesses: z.array(z.string()).max(4),
  recentMoves: z.string().describe("Launches, funding, or strategy shifts in the last 12 months"),
  confidence: z.enum(["low", "medium", "high"]).describe("Confidence given source quality"),
  sources: z.array(z.string()).max(5).describe("URLs actually used"),
});

export type CompetitorProfile = z.infer<typeof competitorProfileSchema>;
