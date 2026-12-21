import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createRedisCheckpointer } from "./infra/checkpointer.js";
import { runAnalysis } from "./services/analysis-runner.js";
import { uniqueNames } from "./utils/slug.js";

const USAGE = `Usage:
  npm run cli -- --company "Acme" --competitors "Notion, Coda, Slite" [--focus "pricing, AI features"] [--thread my-run]
  npm run cli -- --competitors "Notion, Coda, Slite" --thread my-run --resume   # continue an interrupted run`;

function parseCli() {
  const { values } = parseArgs({
    options: {
      company: { type: "string" },
      competitors: { type: "string" },
      focus: { type: "string" },
      thread: { type: "string" },
      resume: { type: "boolean", default: false },
    },
  });

  const competitors = uniqueNames((values.competitors ?? "").split(","));
  if (competitors.length < 2) {
    console.error(USAGE);
    process.exit(1);
  }
  return {
    request: { competitors, company: values.company, focus: values.focus },
    resume: values.resume ?? false,
    threadId: values.thread ?? `competitors-${Date.now()}`,
  };
}

async function main() {
  const { request, resume, threadId } = parseCli();
  const checkpointer = await createRedisCheckpointer();

  try {
    console.log(`thread: ${threadId}\n`);
    const report = await runAnalysis({
      request,
      threadId,
      checkpointer,
      resume,
      onEvent: (e) =>
        e.type === "agent_started" && console.log(`> ${e.agent} working...`),
    });

    await mkdir("reports", { recursive: true });
    const file = `reports/${threadId}.md`;
    await writeFile(file, report);
    console.log(`\n${report}\n\nSaved to ${file}`);
  } finally {
    await checkpointer.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
