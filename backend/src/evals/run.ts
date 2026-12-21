import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { publish } from "./store.js";
import { cases, score } from "./suite.js";

const { values: { live } } = parseArgs({ options: { live: { type: "boolean" } } });
const id = randomUUID();
const mode = live ? "live" : "sample";
const runner = live ? await import("../services/analysis-runner.js") : null;
const checkpointer = live
  ? await (await import("../infra/checkpointer.js")).createRedisCheckpointer()
  : null;

const results = [];
try {
  for (const [index, test] of cases.entries()) {
    const { competitors, focus } = test;
    const start = Date.now();
    let report = "";
    let failed = false;
    try {
      report = runner && checkpointer
        ? await runner.runAnalysis({ request: { competitors, focus }, threadId: id + "-" + index, checkpointer })
        : test.sample;
    } catch (error) {
      console.error(competitors, error);
      failed = true;
    }
    const checks = score(test, report).map(check => ({
      ...check, passed: !failed && check.passed,
    }));
    results.push({ competitors, focus, report, failed, checks, durationMs: Date.now() - start });
    console.log(competitors.join(" vs "), failed ? "Execution failed" : "");
    for (const check of checks) console.log(check.passed ? "  PASS" : "  FAIL", check.label);
  }
  const checks = results.flatMap(result => result.checks);
  const passed = checks.filter(check => check.passed).length;
  await publish(id, { mode, finishedAt: new Date().toISOString(), results, passed, total: checks.length });
  console.log(`${mode}: ${passed}/${checks.length} checks passed · reports/evals/latest.json · /evals`);
  if (passed !== checks.length) process.exitCode = 1;
} finally {
  await checkpointer?.end();
}
