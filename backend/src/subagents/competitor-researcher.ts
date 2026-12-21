import type { SubAgent } from "deepagents";
import { toolStrategy } from "langchain";
import { createResearcherModel } from "../models/deepseek.js";
import {
  researcherDescription,
  researcherSystemPrompt,
} from "../prompts/competitor-researcher.js";
import { competitorProfileSchema } from "../schemas/competitor-profile.js";
import { researchTools } from "../tools/research-tools.js";
import { slugify } from "../utils/slug.js";

export const researcherNameFor = (competitor: string): string =>
  `researcher-${slugify(competitor)}`;

/**
 * Factory: one isolated sub-agent per competitor.
 * Same config for every competitor, only the subject changes (DRY).
 */
export function buildCompetitorResearcher(competitor: string): SubAgent {
  return {
    name: researcherNameFor(competitor),
    description: researcherDescription(competitor),
    systemPrompt: researcherSystemPrompt(competitor),
    model: createResearcherModel(),
    tools: researchTools,
    // ChatDeepSeek advertises native JSON-schema support, so passing the bare
    // Zod schema makes LangChain pick ProviderStrategy. DeepSeek doesn't
    // reliably satisfy that format; tool calling works and auto-retries on
    // schema validation errors.
    responseFormat: toolStrategy(competitorProfileSchema),
  };
}

export const buildCompetitorResearchers = (
  competitors: readonly string[],
): SubAgent[] => competitors.map(buildCompetitorResearcher);
