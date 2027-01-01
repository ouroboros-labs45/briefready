import { readFile, mkdtemp, writeFile, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";

export function parseArgs(args) {
  const options = {
    names: [],
    max: 72,
    file: undefined,
    onlyFile: false,
    interval: 0,
    evidence: false,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--only-file") options.onlyFile = true;
    else if (arg === "--evidence") options.evidence = true;
    else if (arg === "--interval-ms") {
      const value = args[++i];
      if (!/^\d+$/.test(value) || Number(value) > 60000)
        throw Error("Expected an interval from 0 to 60000 milliseconds");
      options.interval = Number(value);
    } else if (arg === "--max-requests") {
      const value = args[++i];
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
        throw Error("Expected a nonnegative request limit");
      options.max = Number(value);
    } else if (arg === "--file" || arg.endsWith(".json")) {
      const file = arg === "--file" ? args[++i] : arg;
      if (!file || options.file) throw Error("Expected one extra JSON file");
      options.file = file;
    } else if (arg.startsWith("--")) throw Error("Unknown option");
    else options.names.push(arg);
  }
  if (options.onlyFile && !options.file)
    throw Error("--only-file needs a file");
  return options;
}

export function selectCases(cases, names) {
  const selected = names.length ? new Set(names) : Object.keys(cases);
  return [...selected].map((name) => {
    if (!Object.hasOwn(cases, name)) throw Error("Unknown case: " + name);
    const value = cases[name];
    const entry = typeof value === "string" ? { text: value } : value;
    if (
      typeof entry?.text !== "string" ||
      !entry.text.trim() ||
      entry.text.length > 20000
    )
      throw Error("Invalid case: " + name);
    return [name, entry];
  });
}

const normalize = (value) => value.toLowerCase().trim().replace(/\s+/g, " ");
function identity(item) {
  return [item.decision ?? item.topic, item.claim ?? item.topic]
    .map(normalize)
    .join("|");
}
function firstQuestion(result) {
  const id = result.questions[0]?.itemId;
  const item = result.items.find((item) => item.id === id);
  return item?.decision || id || "";
}
function labelsOf(result) {
  return Object.fromEntries(
    result.items.map((item) => [identity(item), item.label]),
  );
}

export function score(result, labels = {}) {
  const scores = {};
  const confirmed = result.items.filter((i) => i.label === "confirmed");
  const missing = result.items.filter((i) => i.label === "missing");
  const matches = (item, label) =>
    [item.id, item.decision, item.topic, item.claim].some(
      (value) => value && normalize(value) === normalize(label),
    );
  if (labels.confirmed) {
    const found = labels.confirmed.filter((label) =>
      confirmed.some((item) => matches(item, label)),
    ).length;
    scores.confirmed = [found, labels.confirmed.length];
  }
  if (labels.unsupported || labels.confirmed) {
    const unsupported = (item) =>
      labels.unsupported
        ? labels.unsupported.some((label) => matches(item, label))
        : !labels.confirmed.some((label) => matches(item, label));
    scores.unsupported = [
      confirmed.filter(unsupported).length,
      confirmed.length,
    ];
  }
  if (labels.missing) {
    scores.missing = [
      labels.missing.filter((label) =>
        missing.some((item) => matches(item, label)),
      ).length,
      labels.missing.length,
    ];
  }
  if (labels.firstQuestion)
    scores.firstQuestion = [
      Number(
        normalize(firstQuestion(result)) === normalize(labels.firstQuestion),
      ),
      1,
    ];
  return scores;
}

export function compare(results) {
  if (results.length !== 3) return [0, 0];
  const signature = (result) =>
    JSON.stringify([
      result.source,
      Object.entries(labelsOf(result)).sort(),
      firstQuestion(result),
    ]);
  return [
    Number(
      results.every((result) => signature(result) === signature(results[0])),
    ),
    1,
  ];
}

export async function runCases(
  entries,
  max,
  review,
  { interval = 0, evidence = false } = {},
) {
  /** @type {{requests:number, cases:{name:string,runs:object[],identical:number[]}[],counts:Record<string,number[]>}} */
  const report = { requests: 0, cases: [], counts: {} };
  let exhausted = false;
  let nextStart = 0;
  function attempt() {
    if (report.requests >= max) {
      exhausted = true;
      throw Error("budget");
    }
    report.requests++;
  }
  function add(key, [count, total]) {
    const row = (report.counts[key] ??= [0, 0]);
    row[0] += count;
    row[1] += total;
  }
  for (const [name, entry] of entries) {
    if (report.requests >= max) break;
    const runs = [];
    const results = [];
    let previous;
    for (let run = 1; run <= 3 && report.requests < max; run++) {
      const dropped = [];
      const decisions = new Map();
      const wait = nextStart - performance.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      const start = performance.now();
      const before = report.requests;
      const result = await review(
        entry.text,
        (code) => dropped.push(code),
        entry.client,
        attempt,
        decisions,
      );
      const ms = Math.round(performance.now() - start);
      const calls = report.requests - before;
      nextStart = start + interval * calls;
      if (exhausted) break;
      // Decision keys are internal and must never be added to the API response.
      const scored = {
        ...result,
        items: result.items.map((item) => ({
          ...item,
          decision: decisions.get(item.id),
        })),
      };
      const labels = labelsOf(scored);
      const changes = previous
        ? [...new Set([...Object.keys(previous), ...Object.keys(labels)])]
            .filter((key) => previous[key] !== labels[key])
            .map((key) => [
              key,
              previous[key] ?? "absent",
              labels[key] ?? "absent",
            ])
        : [];
      previous = labels;
      const scores = score(scored, entry.labels);
      for (const [key, pair] of Object.entries(scores)) add(key, pair);
      runs.push({
        run,
        ms,
        calls,
        ...(evidence
          ? { items: scored.items, questions: scored.questions }
          : {}),
        source: result.source,
        labels,
        firstQuestion: firstQuestion(scored),
        changes,
        dropped,
        scores,
      });
      results.push(scored);
      console.log(
        name,
        run,
        result.source,
        ms,
        "ms",
        "changes",
        changes.length,
        "drops",
        dropped,
      );
    }
    const identical = compare(results);
    add("identical", identical);
    report.cases.push({ name, runs, identical });
  }
  return report;
}

async function main() {
  if (!process.env.GEMINI_API_KEY && !process.env.ADAPTION_API_KEY) {
    console.log("No GEMINI_API_KEY or ADAPTION_API_KEY set. No requests sent.");
    return;
  }
  const options = parseArgs(process.argv.slice(2));
  const samples = JSON.parse(
    await readFile("tests/requests/made-up.json", "utf8"),
  );
  const extra = options.file
    ? JSON.parse(await readFile(options.file, "utf8"))
    : {};
  const cases = selectCases(
    options.onlyFile ? extra : { ...samples, ...extra },
    options.names,
  );
  const parent = await realpath(tmpdir());
  const path = relative(await realpath("."), parent);
  if (!path || (!path.startsWith("..") && !isAbsolute(path)))
    throw Error("Select a temporary directory outside the checkout");
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: false,
    envDir: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: "custom",
  });
  try {
    const { review } = await server.ssrLoadModule("/lib/server/review.ts");
    const report = await runCases(cases, options.max, review, options);
    const directory = await mkdtemp(join(parent, "briefready-"));
    const file = join(directory, "results.json");
    await writeFile(file, JSON.stringify(report, null, 2), { mode: 0o600 });
    console.log("Requests", report.requests + "/" + options.max);
    for (const [key, pair] of Object.entries(report.counts))
      console.log(key, pair.join("/"));
    const times = report.cases
      .flatMap((c) => c.runs.map((r) => r.ms))
      .sort((a, b) => a - b);
    if (times.length) {
      const percentile = (p) => times[Math.ceil(times.length * p) - 1];
      console.log(
        "Review ms (median / p95)",
        percentile(0.5),
        "/",
        percentile(0.95),
      );
    }
    console.log("Results", file);
  } finally {
    await server.close();
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
