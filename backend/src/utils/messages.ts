import type { BaseMessage } from "@langchain/core/messages";

/** Extract the plain text of the last AI message in a message list. */
export function lastAssistantText(messages: readonly BaseMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && m.getType() === "ai" && m.text) return m.text;
  }
  return "";
}
