import { expect, it } from "vitest";
import {
  parseArgs,
  selectCases,
  score,
  compare,
  runCases,
} from "../scripts/try.mjs";

const cases = {
  one: "sample",
  two: {
    text: "extra",
    labels: { confirmed: ["logo"], missing: ["pages"], firstQuestion: "pages" },
  },
};
const result = {
  source: "model",
  items: [
    { id: "item1", topic: "Logo", claim: "Logo", label: "confirmed" },
    { id: "pages", topic: "Pages", claim: null, label: "missing" },
  ],
  questions: [{ itemId: "pages" }],
};
it("selects cases by name and enforces a numeric request budget", () => {
  const options = parseArgs([
    "--max-requests",
    "3",
    "--file",
    "/tmp/private.json",
    "two",
  ]);
  expect(options.file).toBe("/tmp/private.json");
  expect(options.max).toBe(3);
  expect(selectCases(cases, options.names)).toEqual([["two", cases.two]]);
  expect(() => parseArgs(["--max-requests", "-1"])).toThrow();
  expect(() => selectCases(cases, ["unknown"])).toThrow();
});
it("scores optional labels and compares semantic identities", () => {
  expect(score(result, cases.two.labels)).toEqual({
    confirmed: [1, 1],
    unsupported: [0, 1],
    missing: [1, 1],
    firstQuestion: [1, 1],
  });
  expect(compare([result, result, result])).toEqual([1, 1]);
  expect(compare([result, result])).toEqual([0, 0]);
  expect(compare([result, result, { ...result, items: [] }])).toEqual([0, 1]);
});
it("caps HTTP attempts, including model switches", async () => {
  let count = 0;
  const runs = await runCases(
    [["one", cases.one]],
    3,
    async (
      _text: string,
      _drop: unknown,
      _client: unknown,
      attempt: () => void,
    ) => {
      try {
        for (let i = 0; i < 2; i++) {
          attempt();
          count++;
        }
      } catch {
        return { ...result, source: "fallback" };
      }
      return result;
    },
  );
  expect(count).toBe(3);
  expect(runs.requests).toBe(3);
  expect(runs.cases[0].runs).toHaveLength(1);
});

it("counts explicitly unsupported confirmations and compares reordered items", () => {
  const wrong = {
    ...result,
    items: [
      ...result.items,
      {
        id: "item2",
        topic: "Payments",
        claim: "Add checkout",
        label: "confirmed",
      },
    ],
  };
  expect(
    score(wrong, { confirmed: ["Logo"], unsupported: ["Add checkout"] })
      .unsupported,
  ).toEqual([1, 2]);
  expect(score(wrong, { unsupported: ["Add checkout"] }).unsupported).toEqual([
    1, 2,
  ]);
  const reordered = { ...result, items: [...result.items].reverse() };
  expect(compare([result, reordered, result])).toEqual([1, 1]);
});
it("reads named cases from an extra file path and uses stable decision keys", () => {
  expect(parseArgs(["/tmp/messages.json", "one"]).file).toBe(
    "/tmp/messages.json",
  );
  const changed = {
    ...result,
    items: [
      result.items[0],
      { ...result.items[1], id: "item7", decision: "pages" },
    ],
    questions: [{ itemId: "item7" }],
  };
  expect(score(changed, { firstQuestion: "pages" }).firstQuestion).toEqual([
    1, 1,
  ]);
});

it("isolates an external set and keeps evidence opt-in", async () => {
  expect(() => parseArgs(["--only-file"])).toThrow();
  expect(() => parseArgs(["--interval-ms", "-1"])).toThrow();
  const options = parseArgs([
    "--only-file",
    "/tmp/test.json",
    "--interval-ms",
    "3600",
    "--evidence",
  ]);
  expect(options).toMatchObject({
    onlyFile: true,
    evidence: true,
    interval: 3600,
  });
  for (const evidence of [false, true]) {
    const report = await runCases([["one", cases.one]], 6, async () => result, {
      evidence,
    });
    const first = report.cases[0].runs[0];
    expect(first).toMatchObject({ ms: expect.any(Number), calls: 0 });
    expect("items" in first).toBe(evidence);
  }
});
