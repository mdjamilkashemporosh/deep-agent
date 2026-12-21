import { TavilyExtract, TavilySearch } from "@langchain/tavily";
import { env } from "../config/env.js";

const tavilyApiKey = env.TAVILY_API_KEY;

/** Find candidate pages (official site, pricing, changelog, news, reviews). */
export const webSearch = new TavilySearch({
  tavilyApiKey,
  maxResults: 5,
  topic: "general",
  name: "web_search",
});

/**
 * Pull the full text of specific URLs. These are the "raw pages": large,
 * noisy, and exactly what the orchestrator must never see.
 */
export const readPages = new TavilyExtract({
  tavilyApiKey,
  extractDepth: "basic",
  name: "read_pages",
});

/** Keep tool sets minimal: researchers only search and read. */
export const researchTools = [webSearch, readPages];
