import { createDeepAgent } from "deepagents";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import { createOrchestratorModel } from "./models/deepseek.js";
import { orchestratorSystemPrompt } from "./prompts/orchestrator.js";
import { buildCompetitorResearchers } from "./subagents/competitor-researcher.js";
import { uniqueNames } from "./utils/slug.js";

export interface CompetitorAgentOptions {
  competitors: readonly string[];
  checkpointer: BaseCheckpointSaver;
}

/**
 * Orchestrator has no tools of its own: it can only plan (write_todos),
 * delegate (task) and reason. All raw web content stays inside sub-agents.
 */
export function createCompetitorAnalysisAgent({ competitors, checkpointer }: CompetitorAgentOptions) {
  const names = uniqueNames(competitors);
  if (names.length < 2) {
    throw new Error("Provide at least two competitors to compare.");
  }

  return createDeepAgent({
    name: "orchestrator",
    model: createOrchestratorModel(),
    systemPrompt: orchestratorSystemPrompt(names),
    subagents: buildCompetitorResearchers(names),
    checkpointer,
  });
}
