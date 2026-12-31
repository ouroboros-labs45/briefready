import { readFile } from "node:fs/promises";

if (!process.env.GEMINI_API_KEY) {
  console.log("No GEMINI_API_KEY set. No requests sent.");
  process.exit(0);
}
const { createServer } = await import("vite");
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
try {
  const { review } = await server.ssrLoadModule("/lib/server/review.ts");
  const samples = JSON.parse(
    await readFile("tests/requests/made-up.json", "utf8"),
  );
  for (const [name, text] of Object.entries(samples)) {
    let previous = new Map();
    for (let run = 1; run <= 3; run++) {
      const dropped = [];
      const result = await review(text, (code) => dropped.push(code));
      const labels = new Map(
        result.items.map((i) => [i.id + ":" + i.topic, i.label]),
      );
      const changes = [];
      for (const key of new Set([...previous.keys(), ...labels.keys()])) {
        if (previous.get(key) !== labels.get(key))
          changes.push([
            key,
            previous.get(key) ?? "absent",
            labels.get(key) ?? "absent",
          ]);
      }
      console.log(name, run, result.source, changes, dropped);
      previous = labels;
    }
  }
} finally {
  await server.close();
}
