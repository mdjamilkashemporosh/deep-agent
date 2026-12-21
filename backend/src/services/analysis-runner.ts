import type { BaseMessage } from "@langchain/core/messages";
import type { BaseCheckpointSaver } from "@langchain/langgraph";
import { createCompetitorAnalysisAgent } from "../agent.js";
import type { AnalysisEvent, AnalysisRequest } from "../domain/analysis.js";
import { lastAssistantText } from "../utils/messages.js";

export const buildUserMessage = ({ company, competitors, focus }: AnalysisRequest): string =>
  [
    `Analyze these competitors${company ? ` of ${company}` : ""}: ${competitors.join(", ")}.`,
    focus ? `Focus areas: ${focus}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

export interface RunAnalysisOptions {
  request: AnalysisRequest;
  threadId: string;
  checkpointer: BaseCheckpointSaver;
  /** `true` continues the thread from its last checkpoint instead of starting over. */
  resume?: boolean;
  onEvent?: (event: AnalysisEvent) => void;
}

/**
 * The single code path used by both the CLI and the HTTP API.
 * Streams progress (agent names only, never what subagents read) and returns the final report.
 */
export async function runAnalysis({
  request,
  threadId,
  checkpointer,
  resume = false,
  onEvent,
}: RunAnalysisOptions): Promise<string> {
  const agent = createCompetitorAnalysisAgent({ competitors: request.competitors, checkpointer });
  const config = { configurable: { thread_id: threadId }, recursionLimit: 100 };

  // `null` input resumes a thread from its last checkpoint.
  const input = resume
    ? null
    : { messages: [{ role: "user", content: buildUserMessage(request) }] };

  const seen = new Set<string>();
  const stream = await agent.stream(input, { ...config, streamMode: "messages", subgraphs: true });
  for await (const [, [, metadata]] of stream) {
    const name = String(metadata.lc_agent_name ?? "unknown");
    if (!seen.has(name)) {
      seen.add(name);
      onEvent?.({ type: "agent_started", agent: name });
    }
  }

  // getState's generics collapse for deep agents, so narrow the shape we use.
  const state = (await agent.getState(config)) as { values: { messages?: BaseMessage[] } };
  const report = lastAssistantText(state.values.messages ?? []);
  if (!report) throw new Error("The agent finished without producing a report.");
  return report;
}
