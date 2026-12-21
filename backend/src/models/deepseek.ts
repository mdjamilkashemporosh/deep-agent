import { ChatDeepSeek } from "@langchain/deepseek";
import { env } from "../config/env.js";

/** Single place that knows how to build a DeepSeek chat model. */
export function createDeepSeekModel(model: string): ChatDeepSeek {
  return new ChatDeepSeek({
    model,
    temperature: 0,
    apiKey: env.DEEPSEEK_API_KEY,
  });
}

export const createOrchestratorModel = () => createDeepSeekModel(env.ORCHESTRATOR_MODEL);
export const createResearcherModel = () => createDeepSeekModel(env.RESEARCHER_MODEL);
