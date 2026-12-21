import assert from "node:assert/strict";
import test from "node:test";
import { cases, score } from "./suite.js";

test("sample reports meet their rubrics", () => {
  for (const item of cases) {
    assert.deepEqual(score(item, item.sample).filter(check => !check.passed), []);
  }
});

test("missing competitor, table and recommendations fail independently", () => {
  const checks = score(cases[0]!, "Executive summary: Notion pricing and collaboration");
  assert.deepEqual(checks.filter(check => !check.passed).map(check => check.label), [
    "Mentions Coda", "Markdown comparison table", "Next steps",
  ]);
});

test("a brief over the word limit fails", () => {
  const brief = cases[1]!;
  assert.equal(score(brief, brief.sample + " extra".repeat(150)).at(-1)?.passed, false);
});

test("each competitor and focus term is required independently", () => {
  for (const item of cases) {
    for (const term of [...item.competitors, ...item.terms]) {
      const incomplete = item.sample.toLowerCase().replaceAll(term.toLowerCase(), "");
      const failed = score(item, incomplete).filter(check => !check.passed);
      assert.deepEqual(failed.map(check => check.label), ["Mentions " + term]);
    }
  }
});
